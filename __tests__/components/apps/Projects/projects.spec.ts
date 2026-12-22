import { existsSync } from "fs";
import { join } from "path";
import projects from "components/apps/Projects/projects";

describe("project gallery", () => {
  it.each(projects)("$title has its page and media", (project) => {
    const { cover, preview, url } = project;

    [cover, preview, url]
      .filter((path): path is string => Boolean(path))
      .forEach((path) =>
        expect([path, existsSync(join("public", path))]).toStrictEqual([
          path,
          true,
        ])
      );
  });
});
