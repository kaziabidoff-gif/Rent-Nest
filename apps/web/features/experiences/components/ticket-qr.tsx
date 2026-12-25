import qrcode from "qrcode-generator";

/** The white border a reader needs around the code, in squares. */
const MARGIN = 4;

/** A ticket code as a QR code. Dark on white in both themes, so any camera can read it. */
export function TicketQr({ code, label }: { code: string; label: string }) {
  const qr = qrcode(0, "M");
  qr.addData(code);
  qr.make();
  const count = qr.getModuleCount();
  const squares: string[] = [];
  for (let row = 0; row < count; row += 1)
    for (let column = 0; column < count; column += 1)
      if (qr.isDark(row, column)) squares.push(`M${column + MARGIN} ${row + MARGIN}h1v1h-1z`);
  const size = count + MARGIN * 2;
  return (
    <svg className="ticket-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={squares.join("")} fill="#000" />
    </svg>
  );
}
