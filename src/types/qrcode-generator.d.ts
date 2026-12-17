declare module "qrcode-generator" {
  type QRCode = {
    addData(value: string): void;
    make(): void;
    createDataURL(cellSize?: number, margin?: number): string;
  };

  function qrcode(typeNumber?: number, errorCorrectionLevel?: "L" | "M" | "Q" | "H"): QRCode;
  export default qrcode;
}
