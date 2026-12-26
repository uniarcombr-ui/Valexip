# Aplicativo Android de operação — APE

O APK oferece duas entradas independentes: **Meu Vale Pix** (autenticação `CASHIER`) e **Eventos e Sorteios** (autenticação própria do domínio de Eventos, com perfil `OPERATOR`). O usuário escolhe a área ao iniciar. Cada área mantém sua própria sessão, permissões, APIs e regras; o acesso administrativo de Eventos não é liberado no APK.

## Isolamento da navegação

- O WebView não abre a página inicial do site.
- A navegação fica limitada às telas de login e operação do caixa, e às telas `/events/login`, `/events/operator` e `/events/change-password` para o operador de Eventos.
- Links para a página inicial, áreas de consumidor, administração e caminhos não autorizados são bloqueados dentro do APK.
- O bloqueio é somente de navegação de páginas. Requisições Fetch/XHR, APIs de operador da maquininha, autenticação, pagamentos, Pix, imagens e demais recursos do site continuam disponíveis no mesmo domínio.
- A tela de login e a área do operador da maquininha usam cabeçalho sem link para a página inicial.

## Impressão térmica

- O recibo oficial e seus dados são fornecidos pelo site; o APK não confirma pagamentos nem cria recibos financeiros.
- A página chama a ponte JavaScript nativa `AndroidPrinter.imprimirReciboJson`, enviando o DTO do recibo confirmado em JSON.
- Eventos e Sorteios chamam `AndroidPrinter.imprimirTituloEventoJson` somente depois de a API confirmar a emissão da participação. O QR Code impresso aponta para a consulta pública do título.
- O Android processa o JSON em `ReceiptBitmapGenerator`, gera o bitmap do recibo e `EscPosHelper` converte a imagem para raster ESC/POS.
- O caminho físico compartilhado é: JSON oficial do produto → gerador de bitmap específico do produto → raster ESC/POS → Bluetooth Classic SPP por `BluetoothPrinterManager`.
- O título de Eventos usa `EventTitleBitmapGenerator`; o cupom do Meu Vale Pix usa `CouponBitmapGenerator`; os recibos de resgate usam `ReceiptBitmapGenerator`. Os layouts e dados não são intercambiáveis.
- O protocolo atual usa largura de 384 pontos (58 mm); o envio Bluetooth é feito em blocos para reduzir perdas em impressoras com buffer limitado. O perfil de 80 mm ainda não está implementado neste APK.
- Não há ponte Capacitor nem fluxo paralelo de impressão HTML/texto no APK atual.
- No navegador comum, a impressão continua usando o fluxo web.

## Ícone e identificação

- O APK atende às duas áreas operacionais, embora mantenha o identificador Android legado `br.com.meuvalepix.app`.
- O launcher utiliza diretamente o vetor nativo `android-app/app/src/main/res/drawable/ic_launcher.xml`; não há geração de imagem de marca durante o build.
- Versão Android: `1.8.0` (código 10). O identificador do pacote foi migrado para `br.com.meuvalepix.app`; a instalação anterior é reconhecida como outro aplicativo e requer instalação limpa.

## Bluetooth

O app lista somente impressoras Bluetooth já pareadas, conecta por Bluetooth Classic SPP e salva o MAC/nome para reconexão. A impressora precisa estar pareada nas configurações Bluetooth do Android antes de ser selecionada no aplicativo. Como não faz descoberta Bluetooth, solicita apenas `BLUETOOTH_CONNECT` no Android 12 ou superior; no Android 11 e anteriores usa a permissão legada `BLUETOOTH`. A permissão é solicitada quando o operador abre a configuração da impressora, não durante o login.

## Gerar APK localmente

Na raiz do repositório:

```bash
cd android-app
gradle assembleDebug
```

Saída: `app/build/outputs/apk/debug/app-debug.apk`.

## GitHub Actions

O workflow `.github/workflows/build-unified-apk.yml` é manual e pode ser iniciado pela aba **Actions**. Ele gera um APK `debug` para testes, não um pacote `release` assinado para distribuição. O artefato `Meu-Vale-Pix-Android-Debug-APK` fica disponível por 14 dias.

## Requisitos

- Min SDK 24
- Target SDK 34
- Java 17
- Gradle 8.7
- Android Gradle Plugin 8.6.1
