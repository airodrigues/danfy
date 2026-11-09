// Inicialização única do UI5. Deve ser o PRIMEIRO import de todo módulo que usa componentes UI5.
// Motivo: as telas (histórico, chaves, admin…) são módulos cliente que o Next avalia antes do Ui5Raiz
// (carregado sob demanda). Sem isto, o primeiro componente registrado faz o boot do UI5 sem a configuração
// e sem os carregadores de idioma (CLDR): o UI5 tenta baixá-los de uma CDN, a CSP bloqueia e surge
// "Failed to fetch". Um teste (test/ui/ui5-init.test.ts) garante a ordem em todos os módulos.
import "./ui5-config";
import "@ui5/webcomponents-react/dist/Assets.js";
import "@ui5/webcomponents-icons/dist/Assets.js";
import "./ui5-idioma";
