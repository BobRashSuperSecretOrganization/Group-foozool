"""Fetch complete reactor lists (who + when) from Telegram with your own account.

The JSON export only names up to 3 recent reactors per emoji (~half of all
reactions). This fills in the rest via messages.getMessageReactionsList.

Needs config.local.toml:
    [telegram]
    api_id = 123456            # from https://my.telegram.org -> API development tools
    api_hash = "abcdef..."
    session = "data/telegram"  # login is stored here (keep it private)

First run asks for your phone number + login code in the terminal.
Resumable: finished messages are recorded in api_cache(source='tg_reactions').
"""
from __future__ import annotations

import asyncio
import json
import sqlite3
import time
import tomllib
from pathlib import Path


def _emoji_key(reaction) -> str:
    from telethon.tl.types import ReactionCustomEmoji, ReactionEmoji
    if isinstance(reaction, ReactionEmoji):
        return reaction.emoticon
    if isinstance(reaction, ReactionCustomEmoji):
        return f"custom:{reaction.document_id}"
    return type(reaction).__name__


async def _sync(con: sqlite3.Connection, chat: str, cfg: dict) -> dict:
    from telethon import TelegramClient, errors, functions
    from telethon.tl.types import PeerChannel, PeerUser

    client = TelegramClient(cfg.get("session", "data/telegram"), int(cfg["api_id"]), cfg["api_hash"])
    await client.start()
    target = int(chat) if chat.lstrip("-").isdigit() else chat
    entity = await client.get_entity(PeerChannel(target) if isinstance(target, int) and target > 0 else target)

    # messages where the export is missing reactors
    todo = [r[0] for r in con.execute("""
        SELECT rc.message_id FROM reaction_count rc
        JOIN post p ON p.message_id = rc.message_id
        GROUP BY rc.message_id
        HAVING sum(rc.count) > (SELECT count(*) FROM reaction r WHERE r.message_id = rc.message_id)
        ORDER BY rc.message_id""")]
    done = {int(r[0]) for r in con.execute("SELECT key FROM api_cache WHERE source='tg_reactions'")}
    todo = [m for m in todo if m not in done]
    print(f"messages needing full reactor lists: {len(todo)}", flush=True)

    # probe visibility once
    if todo:
        probe = await client.get_messages(entity, ids=todo[0])
        if probe and probe.reactions is not None and not probe.reactions.can_see_list:
            await client.disconnect()
            return {"error": "this chat hides reactor lists (can_see_list = false); only export data is available"}

    added = 0
    for i, mid in enumerate(todo, 1):
        users_seen = {}
        offset, rows = None, []
        while True:
            try:
                res = await client(functions.messages.GetMessageReactionsListRequest(
                    peer=entity, id=mid, limit=100, offset=offset))
            except errors.FloodWaitError as e:
                print(f"  flood wait {e.seconds}s", flush=True)
                await asyncio.sleep(e.seconds + 1)
                continue
            except errors.RPCError as e:  # deleted message etc.
                print(f"  message {mid}: {e.__class__.__name__}", flush=True)
                break
            for u in res.users:
                name = " ".join(x for x in (u.first_name, u.last_name) if x) or (u.username or "Deleted Account")
                if f"user{u.id}" not in users_seen or not u.min:
                    users_seen[f"user{u.id}"] = (name, u.username, int(bool(u.deleted)), bool(u.min))
            for pr in res.reactions:
                if isinstance(pr.peer_id, PeerUser):
                    rows.append((mid, _emoji_key(pr.reaction), f"user{pr.peer_id.user_id}", int(pr.date.timestamp()), "api"))
            offset = res.next_offset
            if not offset:
                break
            await asyncio.sleep(0.4)

        con.executemany("""INSERT INTO account(id, display_name, username, is_deleted) VALUES (?,?,?,?)
                           ON CONFLICT(id) DO UPDATE SET username=excluded.username
                           WHERE NOT ? OR excluded.username IS NOT NULL""",
                        [(uid, name, username, deleted, partial)
                         for uid, (name, username, deleted, partial) in users_seen.items()])
        # api rows are authoritative: replace export rows for the same (message, emoji, user)
        con.executemany("INSERT OR REPLACE INTO reaction VALUES (?,?,?,?,?)", rows)
        con.execute("INSERT OR REPLACE INTO api_cache(source, key, status, body, fetched_at) VALUES ('tg_reactions', ?, 200, ?, ?)",
                    (str(mid), json.dumps({"n": len(rows)}), int(time.time())))
        added += len(rows)
        if i % 50 == 0:
            con.commit()
            print(f"  {i}/{len(todo)} messages, {added} reactions", flush=True)
        await asyncio.sleep(0.3)
    con.commit()
    await client.disconnect()
    from .json_export import refresh_account_counts
    refresh_account_counts(con)
    con.commit()
    return {"messages_synced": len(todo), "reactions_written": added}


def run(con: sqlite3.Connection, chat: str, config: Path) -> dict:
    if not config.exists():
        raise SystemExit(f"missing {config}; copy config.example.toml and fill in [telegram] api_id/api_hash")
    cfg = tomllib.loads(config.read_text())["telegram"]
    if "username" not in {row[1] for row in con.execute("PRAGMA table_info(account)")}:
        con.execute("ALTER TABLE account ADD COLUMN username TEXT")
    return asyncio.run(_sync(con, chat, cfg))
