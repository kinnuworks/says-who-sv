import { findCitations } from "../../src/lib/check/extract";
console.log(JSON.stringify(findCitations("- The council voted to extend night buses.\n [1]\n\n[1] https://harbourherald.com/a")));
