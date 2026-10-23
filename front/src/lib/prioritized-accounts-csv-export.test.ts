import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApolloClient } from "@apollo/client";
import type { TFunction } from "i18next";
import type { DocumentNode } from "graphql";
import type { PrioritizedAccountsEdge } from "@/components/exhibitors/prioritized-accounts-table";
import { exportPrioritizedAccountsCsv } from "./prioritized-accounts-csv-export";

const tSp = ((key: string) => key) as TFunction<"salespeople">;

const tEx = ((key: string) => {
  if (key.startsWith("prospectionState.")) {
    return key.replace("prospectionState.", "");
  }
  return key;
}) as TFunction<"exhibitors">;

const exhibitor: PrioritizedAccountsEdge["node"] = {
  id: "exh-1",
  companyName: "BMW FRANCE SA",
  country: "FR",
  sfStatus: null,
  prospectionState: "CONTACTED_NO_DECISION",
  requestedSurfaceSqm: "600",
  surfaceStandNu: "0",
};

/**
 * Captures the CSV the exporter hands to the browser: it never returns the text,
 * it pushes a Blob through an object URL onto a synthetic anchor.
 */
function captureDownload() {
  const anchor = { href: "", download: "", click: vi.fn() };
  const blobs: Blob[] = [];
  vi.stubGlobal("window", {
    document: { createElement: () => anchor },
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob: Blob | MediaSource) => {
    blobs.push(blob as Blob);
    return "blob:test";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  return {
    anchor,
    async csv() {
      expect(blobs).toHaveLength(1);
      return await blobs[0].text();
    },
  };
}

function clientReturning(data: unknown): ApolloClient {
  return {
    query: vi.fn().mockResolvedValue({ data }),
  } as unknown as ApolloClient;
}

const queryDocument = {} as DocumentNode;

async function runExport(
  connectionKey: "exhibitors" | "salespersonExhibitors",
  data: unknown,
) {
  const download = captureDownload();
  await exportPrioritizedAccountsCsv({
    client: clientReturning(data),
    queryDocument,
    variables: {},
    connectionKey,
    locale: "fr",
    tSp,
    tEx,
    filename: "export.csv",
  });
  return { download, csv: await download.csv() };
}

const pageInfo = { hasNextPage: false, endCursor: null };

describe("prioritized-accounts-csv-export", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exporte les arêtes `node` du catalogue comptes", async () => {
    const { csv } = await runExport("exhibitors", {
      exhibitors: { edges: [{ rank: 4, node: exhibitor }], pageInfo },
    });

    const row = csv.split("\n")[1].split(";");
    expect(row[0]).toBe("4");
    expect(row[1]).toBe("BMW FRANCE SA");
  });

  it("exporte les arêtes `exhibitor` du portefeuille commercial", async () => {
    const { csv } = await runExport("salespersonExhibitors", {
      salespersonExhibitors: {
        edges: [{ rank: 4, exhibitor }],
        pageInfo,
      },
    });

    const row = csv.split("\n")[1].split(";");
    expect(row[0]).toBe("4");
    expect(row[1]).toBe("BMW FRANCE SA");
  });

  it("remonte l'état de prospection et la surface demandée", async () => {
    const { csv } = await runExport("salespersonExhibitors", {
      salespersonExhibitors: {
        edges: [{ rank: 1, exhibitor }],
        pageInfo,
      },
    });

    const row = csv.split("\n")[1].split(";");
    expect(row[4]).toBe("CONTACTED_NO_DECISION");
    expect(row[13]).toBe("600 m²");
  });

  it("garde en-têtes et lignes alignés", async () => {
    const { csv } = await runExport("salespersonExhibitors", {
      salespersonExhibitors: {
        edges: [{ rank: 1, exhibitor }],
        pageInfo,
      },
    });

    const [headerLine, rowLine] = csv.split("\n");
    expect(rowLine.split(";")).toHaveLength(headerLine.split(";").length);
  });

  it("échoue bruyamment sur une arête sans exposant", async () => {
    const download = captureDownload();
    await expect(
      exportPrioritizedAccountsCsv({
        client: clientReturning({
          salespersonExhibitors: { edges: [{ rank: 1 }], pageInfo },
        }),
        queryDocument,
        variables: {},
        connectionKey: "salespersonExhibitors",
        locale: "fr",
        tSp,
        tEx,
        filename: "export.csv",
      }),
    ).rejects.toThrow(/exposant/);
    expect(download.anchor.click).not.toHaveBeenCalled();
  });
});
