import { BookingError } from "../bookings/bookings.service";
import { gatewayConfig, type GatewayConfig } from "./payments.gateway";

export function requireGateway(): GatewayConfig {
  const config = gatewayConfig();
  if (!config)
    throw new BookingError(503, "PAYMENTS_NOT_CONFIGURED", "Payments are not set up yet.");
  return config;
}
