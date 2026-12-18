import GitHub from "@mui/icons-material/GitHub";

const project = "github.com/BobRashSuperSecretOrganization/telegram-wrapped-maker";

export function ProjectLink({ credits = false }: { credits?: boolean }) {
  return <a className="cw-project-link" aria-label={credits ? undefined : "View Telegram Wrapped Maker on GitHub"} href={`https://${project}`} target="_blank" rel="noopener noreferrer">
    <GitHub aria-hidden="true" />{credits && "Give us a star on GitHub"}
  </a>;
}

export function ProjectImprint() {
  return <div className="cw-project-imprint"><GitHub />{project}</div>;
}
