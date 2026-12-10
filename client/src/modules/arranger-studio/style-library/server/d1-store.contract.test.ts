import { describeStoreContract } from "../conformance";
import { createTestStore } from "./test-harness";

describeStoreContract("D1StyleStore (SQLite test double, real migrations)", () => ({ store: createTestStore().store }));
