import { describeStoreContract } from "./conformance";
import { MemoryBackend } from "./backends";
import { StyleCatalog } from "./catalog";
import { testLibrary } from "./test-support";

describeStoreContract("StyleCatalog (memory)", () => ({ store: new StyleCatalog(new MemoryBackend(), testLibrary) }));
