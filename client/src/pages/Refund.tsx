import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalPageShell from '../components/Legal/LegalPageShell';
import { DEFAULT_CANCELLATION_LINES } from '../utils/storeBookingPolicies';
import { LEGAL_PATHS, PLATFORM_OPERATOR } from '../constants/platformLegal';

const Refund: React.FC = () => {
  const { t } = useTranslation();
  return (
  <LegalPageShell
    title={t('pc.legalPages.refundTitle')}
    description={t('pc.legalPages.refundDesc')}
    path={LEGAL_PATHS.refund}
  >
    {/* 內文暫維持繁體中文 */}
    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">1. 原則</h2>
      <p>
        我們承諾在預約與結帳流程提前展示應付積分／金額及適用取消規則。個別聯盟場地可設定更嚴格或不同的取消條款；若場地頁或結帳須知與本頁預設不同，以該次預約所顯示的場地政策為準。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">2. 積分充值</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>充值一經成功入帳，積分一般不可退回現金。</li>
        <li>如經本公司書面同意的例外退款，或會扣除合理行政／支付通道成本（會事先說明）。</li>
        <li>優惠贈送積分、推廣碼利益不可兌現。</li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">3. 場地預約取消（平台預設）</h2>
      <p className="mb-3">若場地未另行公布，預設如下：</p>
      <ul className="list-disc pl-5 space-y-2">
        {DEFAULT_CANCELLATION_LINES.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-slate-600">
        退回的積分（如適用）會退回會員帳戶供再次使用，而非自動轉賬現金。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">4. 活動／比賽／課程</h2>
      <p>
        活動、比賽或多分堂課程的退款／取消，以該活動報名頁及確認通知為準；管理員取消課堂時，系統可按該堂已收費用退回相應積分。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">5. 平台或場地原因取消</h2>
      <p>
        因場地未能提供服務、系統重大故障或本公司取消預約，已扣積分一般會退回帳戶。不可抗力（例如場地因安全理由關閉）會按實際情況處理並盡快通知。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">6. 其他收費</h2>
      <p>
        場地或會就違規（例如黑底鞋留痕、損壞設施、超時）收取清潔費或賠償，此等費用會於場地須知列明，並非隱藏收費。結帳以外的現場收費，由場地方按公布規則執行。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">7. 查詢</h2>
      <p>
        退款查詢請提供預約編號／時間，電郵{' '}
        <a href={`mailto:${PLATFORM_OPERATOR.supportEmail}`} className="underline text-pickcourt-navy">
          {PLATFORM_OPERATOR.supportEmail}
        </a>
        。另見{' '}
        <Link to={LEGAL_PATHS.terms} className="underline text-pickcourt-navy">
          服務條款
        </Link>
        。
      </p>
    </section>
  </LegalPageShell>
  );
};

export default Refund;
