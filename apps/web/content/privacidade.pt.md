# Política de Privacidade

Esta política explica quais dados o Danfy trata, para quê, por quanto tempo e quais são os seus direitos conforme a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018). Em resumo: **processamos e descartamos** o XML da sua nota, e só guardamos algo se você tiver uma conta.

## 1. Quem somos

O Danfy é um serviço que gera o DANFSe (o documento auxiliar da NFS-e Nacional) em PDF a partir do XML da nota. O Danfy não é um serviço oficial da Receita Federal nem do Sistema Nacional da NFS-e. Para qualquer assunto de privacidade, fale com {{CONTATO}}.

## 2. O XML da nota: processamos e descartamos

- O XML que você envia é lido e processado em memória, só pelo tempo necessário para validar e gerar o PDF.
- **O XML nunca é armazenado**: não vai para banco de dados, armazenamento de arquivos, disco, registros de log, ferramentas de monitoramento de erros nem de análise de uso.
- Nossos registros técnicos guardam apenas um identificador da requisição, o canal usado (site ou API), o código de resultado, a duração e uma impressão digital (hash SHA-256) do XML, que não permite reconstruir o conteúdo.
- O nome do arquivo enviado também não é registrado.

## 3. O que guardamos, e só com conta

Sem conta, nada do seu documento fica conosco: o PDF é entregue a você e descartado.

Com conta, guardamos:

- **Dados de cadastro:** nome, e-mail e dados de autenticação (senha protegida por hash, ou o vínculo com o provedor de login do Google ou da Microsoft, quando você escolher entrar por eles).
- **O PDF gerado e seus metadados** (por exemplo, número e chave da nota, data e situação da geração), para você consultar o histórico. O PDF fica armazenado por **{{DIAS}} dias** e é apagado automaticamente depois disso.
- **Chaves de API:** guardamos apenas o hash da chave e um prefixo para identificação; a chave completa é mostrada uma única vez.
- **Contadores de uso** (cota diária ou mensal) e registros de auditoria de ações administrativas.

O PDF de um DANFSe contém os dados que já constam na nota (como CNPJ/CPF, nomes e valores). Por isso ele é acessível só pela conta que o gerou, por meio de links assinados e de curta duração.

## 4. Uso sem conta e o seu IP

Para limitar abusos no uso sem cadastro, aplicamos um limite diário por visitante. O seu endereço IP **nunca é guardado em texto**: ele é transformado em um código irreversível (HMAC, com uma chave secreta nossa) e só esse código é usado para contar os envios do dia. Para a proteção contra robôs, o endereço IP também é enviado ao Cloudflare Turnstile no envio sem conta e no cadastro.

## 5. Para que usamos os dados

- Prestar o serviço (validar o XML, gerar e entregar o PDF e manter o histórico da conta).
- Proteger o serviço contra fraude e abuso, aplicar limites de uso e investigar falhas.
- Comunicar-nos com você (confirmação de cadastro, recuperação de senha e avisos do serviço).
- Cumprir obrigações legais.

As bases legais são a execução do contrato com você (serviço solicitado), o legítimo interesse (segurança e prevenção a abusos) e o cumprimento de obrigação legal. Não vendemos dados pessoais nem os usamos para publicidade.

## 6. Quem trata dados em nosso nome (subprocessadores)

Usamos os fornecedores abaixo. Sempre que o serviço permite, a hospedagem e os dados ficam em São Paulo.

- **Vercel:** hospedagem da aplicação e das funções que processam o XML, na região de São Paulo; também fornece a medição de acessos sem cookies.
- **Supabase:** banco de dados, autenticação e armazenamento dos PDFs, com o projeto hospedado em São Paulo.
- **Cloudflare:** verificação anti-robô (Turnstile) no envio sem conta e no cadastro, e proteção de rede.
- **Resend:** envio dos e-mails do serviço (confirmação de cadastro, recuperação de senha e avisos).
- **Sentry:** monitoramento de erros da aplicação, configurado para nunca receber o XML nem o PDF.

Alguns desses fornecedores podem tratar dados fora do Brasil (por exemplo, e-mail e monitoramento). Nesses casos, a transferência internacional ocorre com as salvaguardas previstas na LGPD.

## 7. Cookies

Usamos apenas o necessário: um cookie para lembrar o seu tema (claro, escuro ou automático), um para o idioma e os cookies de sessão da sua conta. A medição de acessos não usa cookies de rastreamento.

## 8. Seus direitos (LGPD)

Você pode, a qualquer momento, pedir:

- confirmação de que tratamos seus dados e acesso a eles;
- correção de dados incompletos ou desatualizados;
- anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade;
- portabilidade dos dados;
- informação sobre com quem compartilhamos os dados;
- revogação do consentimento, quando for a base legal usada;
- **exclusão da conta**: ao excluir a conta, apagamos os seus PDFs, o histórico e as chaves de API.

Para exercer qualquer direito, escreva para {{CONTATO}}. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).

## 9. Retenção

- XML: nunca armazenado.
- PDF e metadados da geração: {{DIAS}} dias, e só para contas; a remoção é automática.
- Dados da conta: até a exclusão da conta.
- Registros técnicos sem conteúdo do documento: pelo tempo necessário para segurança e diagnóstico.

## 10. Segurança

Usamos conexão criptografada, controle de acesso por linha no banco, chaves de API guardadas apenas como hash, armazenamento privado com links assinados de curta duração, autenticação em duas etapas para a administração e cabeçalhos de segurança no navegador. Nenhum sistema é totalmente imune; se ocorrer um incidente relevante, avisaremos você e a ANPD conforme a lei.

## 11. Mudanças nesta política

Podemos atualizar esta política. Mudanças relevantes serão informadas no site e, para quem tem conta, por e-mail.

## 12. Contato

Dúvidas ou pedidos sobre privacidade: {{CONTATO}}.
