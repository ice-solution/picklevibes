import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalPageShell from '../components/Legal/LegalPageShell';
import { LEGAL_PATHS, PLATFORM_OPERATOR } from '../constants/platformLegal';

const Cookies: React.FC = () => {
  const { t } = useTranslation();
  return (
  <LegalPageShell
    title={t('pc.legalPages.cookiesTitle')}
    description={t('pc.legalPages.cookiesDesc')}
    path={LEGAL_PATHS.cookies}
  >
    {/* 內文暫維持繁體中文 */}
    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">1. 甚麼是 Cookie</h2>
      <p>
        Cookie 是儲存在您裝置上的小型文字檔。我們亦可能使用本地儲存、像素或類似技術，以維持登入狀態、記住偏好及（在您同意下）了解網站使用情況。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">2. 我們使用的類別</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          <strong className="text-slate-900">必要：</strong>
          登入工作階段、保安、預約流程、負荷平衡。沒有這些，核心功能無法運作。
        </li>
        <li>
          <strong className="text-slate-900">功能：</strong>
          記住語言、Cookie 同意選擇等。
        </li>
        <li>
          <strong className="text-slate-900">分析（可選）：</strong>
          了解頁面表現與錯誤，僅在您同意「接受全部」後啟用。
        </li>
        <li>
          <strong className="text-slate-900">行銷（可選）：</strong>
          目前如未啟用相關標籤則不會載入；日後啟用亦須先取得同意。
        </li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">3. 第三方 SDK／服務（檢查清單）</h2>
      <p className="mb-3">視乎您使用的功能，平台可能載入或連接：</p>
      <ul className="list-disc pl-5 space-y-2">
        <li>Google 登入（身份驗證）</li>
        <li>支付／充值相關服務供應商（完成交易）</li>
        <li>電郵或 WhatsApp 訊息基礎設施（交易／通知）</li>
        <li>雲端託管與內容傳遞（網站運作）</li>
      </ul>
      <p className="mt-3">
        我們會定期檢視第三方工具，避免收集與服務無關的多餘資料。詳見{' '}
        <Link to={LEGAL_PATHS.privacy} className="underline text-pickcourt-navy">
          隱私權政策
        </Link>
        。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">4. 管理同意</h2>
      <p>
        首次到訪會顯示 Cookie 同意視窗。您可選擇「只接受必要」或「接受全部」。清除瀏覽器資料後或會再次詢問。您亦可透過瀏覽器設定刪除 Cookie；停用必要
        Cookie 可能導致無法登入或完成預約。
      </p>
      <p className="mt-3">
        若要重置同意，可清除本站的網站資料，或電郵{' '}
        <a href={`mailto:${PLATFORM_OPERATOR.privacyEmail}`} className="underline text-pickcourt-navy">
          {PLATFORM_OPERATOR.privacyEmail}
        </a>
        。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">5. 更新</h2>
      <p>本政策可隨服務變更更新，並於本頁標示最後更新日期。</p>
    </section>
  </LegalPageShell>
  );
};

export default Cookies;
