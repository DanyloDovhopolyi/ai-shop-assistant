import { createInMemoryPaymentGateway } from "./in-memory-payment-gateway";
import { describePaymentGatewayContract } from "./payment-gateway.contract";

describePaymentGatewayContract(
  "in-memory payment gateway",
  createInMemoryPaymentGateway,
);
