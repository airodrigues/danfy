import { renderSemAssinatura } from "@danfy/core/testing";
import { servirRender } from "../../src/server/render/protocolo";

servirRender((input) => renderSemAssinatura(input));
