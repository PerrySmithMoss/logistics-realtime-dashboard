"server-only";

import { type FleetSnapshot, type FleetVehicle } from "@fleet/common/types";
import { serverEnv } from "@/config/server-env";
import { createHttpClient } from "@/shared/lib/http-client";

const http = createHttpClient({
  baseUrl: serverEnv.FLEET_API_BASE_URL,
  timeout: 8000,
  retries: 2,
  defaultHeaders: {
    "X-Internal-Secret": serverEnv.FLEET_API_INTERNAL_KEY,
  },
});

export const fleetRepository = {
  getSnapshot: (): Promise<FleetSnapshot> =>
    http.get<FleetSnapshot>("/api/v1/fleet/snapshot", {
      cache: "no-store",
      label: "Fleet_Snapshot",
      transform: true,
    }),

  getVehicleById: async (id: string): Promise<FleetVehicle> => {
    const vehicleId = typeof id === "string" ? id.trim() : "";
    if (!vehicleId || vehicleId === "." || vehicleId === "..") {
      throw new Error("Invalid vehicle ID");
    }

    return http.get<FleetVehicle>(`/api/v1/fleet/vehicles/${encodeURIComponent(vehicleId)}`, {
      label: "Fleet_VehicleById",
      transform: true,
    });
  },
};
