import StarRounded from "@mui/icons-material/StarRounded";

const project = "github.com/barbodak/Group-foozool";

export function ProjectLink({ credits = false }: { credits?: boolean }) {
  return <a className="cw-project-link" href={`https://${project}`} target="_blank" rel="noopener noreferrer">
    <StarRounded />{credits ? "Star Group-foozool on GitHub" : "Star on GitHub"}
  </a>;
}

export function ProjectImprint() {
  return <div className="cw-project-imprint"><StarRounded />{project}</div>;
}
