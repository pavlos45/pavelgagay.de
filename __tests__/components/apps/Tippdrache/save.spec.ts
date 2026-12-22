import { existsSync } from "fs";
import { SKINS, THEMES } from "components/apps/Tippdrache/catalog";
import {
  addRun,
  chooseSkin,
  chooseTheme,
  parseSave,
} from "components/apps/Tippdrache/save";

const newSave = parseSave("");

describe("shop", () => {
  it("adds the points of a run", () => {
    const save = addRun(addRun(newSave, 300), 200);

    expect(save.points).toBe(500);
    expect(save.best).toBe(300);
  });

  it("does not sell what is too expensive", () => {
    expect(chooseSkin(newSave, "robot")).toBe(newSave);
    expect(chooseTheme(newSave, "night")).toBe(newSave);
  });

  it("sells once and puts it on", () => {
    const rich = addRun(newSave, SKINS.hat.price + 10);
    const bought = chooseSkin(rich, "hat");
    const again = chooseSkin(chooseSkin(bought, "dragon"), "hat");

    expect(bought.points).toBe(10);
    expect(bought.skin).toBe("hat");
    expect(again).toStrictEqual(bought);
  });

  it("sells themes too", () => {
    const save = chooseTheme(addRun(newSave, THEMES.night.price), "night");

    expect(save).toMatchObject({ points: 0, theme: "night" });
  });
});

describe("saved game", () => {
  it("survives a round trip", () => {
    const save = chooseSkin(addRun(newSave, 5000), "ninja");

    expect(parseSave(JSON.stringify(save))).toStrictEqual(save);
  });

  it.each(["", "null", "{", "[]", '{"points":"x","skin":"robot","skins":5}'])(
    "starts over with %j",
    (json) => expect(parseSave(json)).toStrictEqual(newSave)
  );
});

describe("shortcuts", () => {
  it.each([
    "public/Users/Public/Desktop/Tippdrache.url",
    "public/Users/Public/Start Menu/Games/Tippdrache.url",
    "public/System/Icons/48x48/tippdrache.webp",
  ])("%s is there", (path) => expect(existsSync(path)).toBe(true));
});
