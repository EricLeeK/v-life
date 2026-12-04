import { ShareQrBadge } from "./ShareQrBadge";
import { OFFICIAL_SITE_HOST, OFFICIAL_SITE_URL, type ShareQrMode } from "./shareModels";
import "./share-card-footer.css";

export function ShareCardFooter({
  page,
  label,
  date,
  qrMode,
}: {
  page: string;
  label: string;
  date: string;
  qrMode: ShareQrMode;
}) {
  const showQr = qrMode === "corner";

  return (
    <footer className="vlife-share-footer">
      <div className="vlife-share-footer-left">
        <strong>{page} / 08</strong>
        <span>·</span>
        <span>{label}</span>
      </div>
      <div className="vlife-share-footer-right" data-qr-mode={qrMode}>
        <div className="vlife-share-qr-wrap" data-share-qr="corner" aria-hidden={!showQr}>
          <div className="vlife-share-qr-meta">
            <span className="vlife-share-qr-brand">V-Life</span>
            <span className="vlife-share-qr-url">{OFFICIAL_SITE_HOST}</span>
          </div>
          <div className="vlife-share-qr-box">
            <ShareQrBadge url={OFFICIAL_SITE_URL} size={34} />
          </div>
        </div>
        <span className="tabular-nums" data-share-qr="off" aria-hidden={showQr}>{date}</span>
      </div>
    </footer>
  );
}
