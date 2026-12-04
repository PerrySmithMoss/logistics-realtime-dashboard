import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server } from "../../../../../tests/setup/msw-server";
import { initialFleetSnapshot } from "../../../../../tests/mocks/fleet-fixtures";
import { FetchError } from "@/shared/errors";

vi.mock("server-only", () => ({}));

import { fleetRepository } from "../fleet.repository";

describe("fleetRepository integration", () => {
  afterEach(() => {
    server.resetHandlers();
  });

  it("requests the fleet snapshot with the expected contract and unwraps the payload", async () => {
    server.use(
      http.get("http://127.0.0.1:4000/api/v1/fleet/snapshot", ({ request }) => {
        expect(request.headers.get("x-internal-secret")).toBe("test-internal-key");

        return HttpResponse.json({
          success: true,
          data: initialFleetSnapshot,
          meta: { traceId: "trace-1" },
        });
      }),
    );

    await expect(fleetRepository.getSnapshot()).resolves.toEqual(initialFleetSnapshot);
  });

  it("sends a display identifier as a single path segment", async () => {
    const id = "City bus #42";
    const vehicle = { ...initialFleetSnapshot.vehicles[0], id };
    server.use(
      http.get("http://127.0.0.1:4000/api/v1/fleet/vehicles/:id", ({ request, params }) => {
        const url = new URL(request.url);
        expect(url.pathname).toBe("/api/v1/fleet/vehicles/City%20bus%20%2342");
        expect(url.search).toBe("");
        expect(params.id).toBe(id);
        return HttpResponse.json({ success: true, data: vehicle, meta: { traceId: "trace-1" } });
      }),
    );

    await expect(fleetRepository.getVehicleById(id)).resolves.toEqual(vehicle);
  });

  it.each(["", " ", ".", ".."])("rejects a missing or reserved vehicle ID %j", async (id) => {
    await expect(fleetRepository.getVehicleById(id)).rejects.toThrow("Invalid vehicle ID");
  });

  it("surfaces upstream HTTP failures as FetchError", async () => {
    server.use(
      http.get("http://127.0.0.1:4000/api/v1/fleet/vehicles/:id", () =>
        HttpResponse.json({ message: "Vehicle not found" }, { status: 404 }),
      ),
    );

    await expect(fleetRepository.getVehicleById("VHC-404")).rejects.toMatchObject({
      message: "Fleet_VehicleById: Vehicle not found",
      status: 404,
    } satisfies Partial<FetchError>);
  });
});
