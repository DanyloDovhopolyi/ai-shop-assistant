import { createInMemoryOrderStore } from "./in-memory-order-store";
import { describeOrderStoreContract } from "./order-store.contract";

describeOrderStoreContract("in-memory order store", createInMemoryOrderStore);
