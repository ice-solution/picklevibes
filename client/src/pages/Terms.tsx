import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalPageShell from '../components/Legal/LegalPageShell';
import { LEGAL_PATHS, PLATFORM_OPERATOR } from '../constants/platformLegal';

const Terms: React.FC = () => {
  const { t } = useTranslation();
  return (
  <LegalPageShell
    title={t('pc.legalPages.termsTitle')}
    description={t('pc.legalPages.termsDesc')}
    path={LEGAL_PATHS.terms}
  >
    {/* 內文暫維持繁體中文 */}
    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">1. 接受條款</h2>
      <p>
        本《服務條款》構成您與 {PLATFORM_OPERATOR.legalName}（「本公司」）之間的協議，適用於網站{' '}
        {PLATFORM_OPERATOR.domain}、應用程式及相關服務（「本服務」）。註冊、登入、充值或使用本服務，即表示您已閱讀並同意本條款、{' '}
        <Link to={LEGAL_PATHS.privacy} className="underline text-pickcourt-navy">
          隱私權政策
        </Link>
        、
        <Link to={LEGAL_PATHS.refund} className="underline text-pickcourt-navy">
          退款政策
        </Link>
        及
        <Link to={LEGAL_PATHS.cookies} className="underline text-pickcourt-navy">
          Cookie 政策
        </Link>
        。如不同意，請停止使用。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">2. 平台性質</h2>
      <p>
        PickCourt 提供聯盟式預約與會員基礎設施。個別場地由獨立營運者管理，場地規則、開放時間、設施狀況以該場地當日公布及預約頁顯示為準。本公司致力如實展示價格與可用時段，不會故意隱藏必收費用；結帳前顯示的積分／金額為您應付之依據。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">3. 會員帳戶</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>您須提供真實、準確資料，並妥善保管登入資料。</li>
        <li>未滿 18 歲須在父母或法定監護人同意及監督下使用。</li>
        <li>發現未授權使用請立即通知我們。</li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">4. 預約、積分與收費</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>服務採積分或其他指定付款方式；充值／購買一經完成，除退款政策列明外不可兌現。</li>
        <li>預約確認時會按系統顯示扣除積分或收費；時段、場地、加人等會影響總額，請於確認前核對。</li>
        <li>優惠碼／推廣受其個別條款約束，不可兌換現金。</li>
        <li>取消、改期及惡劣天氣安排以退款政策及該場地預約須知為準。</li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">5. 場地使用</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>遵守場地使用須知（例如鞋底顏色、禁止吸煙飲酒、準時進離場）。</li>
        <li>愛護設施；因您的行為造成損壞，場地或本公司可追討合理費用。</li>
        <li>場地或設閉路電視以保安；處理方式受私隱政策約束。</li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">6. 內容與陳述</h2>
      <p>
        我們禁止虛假評價、誤導宣傳及無根據宣稱。用戶生成內容須真實合法；本公司可移除違規內容。行銷文案如含示例或估計數字，會清楚標示，避免誤導。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">7. 風險與責任限制</h2>
      <p>
        匹克球等運動存在固有風險；您同意自行評估並小心使用設施。在法律允許範圍內，本公司對間接、附帶或衍生損失不承擔責任；對個人財物遺失不作保證。場地設備臨時故障時我們會盡力協調，惟未必對時間損失作額外賠償（已扣積分按退款政策處理）。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">8. 暫停或終止</h2>
      <p>
        如您嚴重違規、欺詐或濫用系統，本公司可暫停或終止帳戶。您亦可申請關閉帳戶及刪除資料（見私隱政策）。終止後剩餘積分一般不可兌現。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">9. 修訂</h2>
      <p>
        本公司可更新本條款並於本頁公布。繼續使用即視為接受更新後條款（依法另有規定除外）。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">10. 管轄法律</h2>
      <p>{PLATFORM_OPERATOR.jurisdiction}。</p>
      <p className="mt-3">
        查詢：
        <a href={`mailto:${PLATFORM_OPERATOR.supportEmail}`} className="underline text-pickcourt-navy ml-1">
          {PLATFORM_OPERATOR.supportEmail}
        </a>
      </p>
    </section>
  </LegalPageShell>
  );
};

export default Terms;
