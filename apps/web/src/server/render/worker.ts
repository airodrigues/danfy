import { loadIcpBrasilTrustStore, render } from "@danfy/core";
import { servirRender } from "./protocolo";

// O trust store é carregado uma vez por worker e reaproveitado em todas as gerações.
const trustStore = loadIcpBrasilTrustStore();

servirRender((input) => render(input, { trustStore }));
