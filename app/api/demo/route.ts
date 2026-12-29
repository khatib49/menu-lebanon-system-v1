import { handle } from "@/lib/api-handler";
import { clientKey } from "@/lib/auth";
import { startDemo } from "@/lib/demo";

/** Starts a visitor's private copy of the Soubra's demo. Answers its `slug`. */
export async function POST(request: Request) {
  return handle(() => startDemo(clientKey(request)));
}
