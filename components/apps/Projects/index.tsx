import { useEffect, useState } from "react";
import projects from "components/apps/Projects/projects";
import StyledProjects from "components/apps/Projects/StyledProjects";
import AppContainer, {
  useAppContainer,
} from "components/system/Apps/AppContainer";
import { type ComponentProcessProps } from "components/system/Apps/RenderComponent";
import { useProcessesActions } from "contexts/process";
import { ICON_PATH } from "utils/constants";

const PROJECTS_ICON = `${ICON_PATH}/projects.webp`;

const canPreview = (): boolean =>
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Projects: FC<ComponentProcessProps> = ({ id }) => {
  const containerProps = useAppContainer(id);
  const { setLoading } = containerProps;
  const { open } = useProcessesActions();
  const [previewUrl, setPreviewUrl] = useState("");

  const stopPreview = (): void => setPreviewUrl("");

  useEffect(() => setLoading(false), [setLoading]);

  return (
    <AppContainer {...containerProps} StyledComponent={StyledProjects}>
      <ol>
        {projects.map(({ cover, kind, preview, title, url }) => {
          const startPreview = (): void => {
            if (preview && canPreview()) setPreviewUrl(url);
          };

          return (
            <li key={url}>
              <button
                onBlur={stopPreview}
                onClick={() => open("Marked", { url }, PROJECTS_ICON)}
                onFocus={startPreview}
                onMouseEnter={startPreview}
                onMouseLeave={stopPreview}
                type="button"
              >
                <figure>
                  <img alt="" src={cover} />
                  {previewUrl === url && (
                    <video src={preview} autoPlay loop muted playsInline />
                  )}
                </figure>
                <strong>{title}</strong>
                <small>{kind}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </AppContainer>
  );
};

export default Projects;
