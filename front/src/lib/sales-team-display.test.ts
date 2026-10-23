import { describe, expect, it } from "vitest";
import { selectSalesTeamMembers } from "./sales-team-display";

const marina = {
  id: "1",
  email: "marina.shilo@comexposium.com",
  name: "Marina SHILO",
  isComexposium: true,
};
const yana = {
  id: "2",
  email: "yana.lacasa@comexposium.com",
  name: "Yana YAKUSHENKO",
  isComexposium: true,
};
const agency = {
  id: "3",
  email: "kmartel@promosalons.com",
  name: "Kaneda MARTEL",
  isComexposium: false,
};
const members = [marina, yana, agency];

describe("selectSalesTeamMembers", () => {
  it("shows only Comexposium reps by default", () => {
    expect(
      selectSalesTeamMembers(members, {
        search: null,
        showAll: false,
      }),
    ).toEqual([marina, yana]);
  });

  it("adds agencies after Comexposium reps on show more", () => {
    expect(
      selectSalesTeamMembers([agency, marina, yana], {
        search: null,
        showAll: true,
      }),
    ).toEqual([marina, yana, agency]);
  });

  it("searches the whole session list by name or email, ignoring accents and case", () => {
    expect(
      selectSalesTeamMembers(members, {
        search: "promosalons",
        showAll: false,
      }),
    ).toEqual([agency]);
    expect(
      selectSalesTeamMembers(members, {
        search: "yakushénko",
        showAll: false,
      }),
    ).toEqual([yana]);
  });
});
