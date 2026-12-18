import GitHub from "@mui/icons-material/GitHub";

// Keep the repo off published stories until its history has been cleaned.
const project = process.env.NODE_ENV === "development" ? "github.com/barbodak/Group-foozool" : null;

export function ProjectLink({ credits = false }: { credits?: boolean }) {
  if (!project) return null;
  return <a className="cw-project-link" aria-label={credits ? undefined : "View Compusic on GitHub"} href={`https://${project}`} target="_blank" rel="noopener noreferrer">
    <GitHub aria-hidden="true" />{credits && "Give us a star on GitHub"}
  </a>;
}

export function ProjectImprint() {
  if (!project) return null;
  return <div className="cw-project-imprint"><GitHub />{project}</div>;
}
