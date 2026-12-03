import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalPageShell from '../components/Legal/LegalPageShell';
import { LEGAL_PATHS, PLATFORM_OPERATOR } from '../constants/platformLegal';

const Privacy: React.FC = () => {
  const { t } = useTranslation();
  return (
  <LegalPageShell
    title={t('pc.legalPages.privacyTitle')}
    description={t('pc.legalPages.privacyDesc')}
    path={LEGAL_PATHS.privacy}
  >
    {/* 內文暫維持繁體中文 */}
    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">1. 我們是誰</h2>
      <p>
        「本公司／我們」指 {PLATFORM_OPERATOR.legalName}（{PLATFORM_OPERATOR.tradingAs}
        ），營運網站 {PLATFORM_OPERATOR.domain} 及相關應用／系統。PickCourt
        是聯盟式匹克球場地與球友平台：場地以 SaaS 獨立營運，球友可透過聯盟會籍預約、充值積分、參加活動或比賽。
      </p>
      <p className="mt-3">
        部分場地服務由加入聯盟的獨立場地方提供；當您於特定場地預約時，該場地或會為履行預約而處理必要資料。詳情亦請參閱相關場地的場地規則。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">2. 我們收集甚麼（只收必要）</h2>
      <p className="mb-3">我們遵循資料最少化原則，只收集提供服務所需的資料，例如：</p>
      <ul className="list-disc pl-5 space-y-2">
        <li>帳戶資料：姓名、電郵、流動電話、登入憑證（經加密處理）</li>
        <li>交易與預約：預約時段、場地、積分／付款紀錄、聯絡資料</li>
        <li>服務通訊：查詢、投訴、客服對話紀錄</li>
        <li>技術資料：裝置／瀏覽器類型、IP、日誌、Cookie（見{' '}
          <Link to={LEGAL_PATHS.cookies} className="underline text-pickcourt-navy">
            Cookie 政策
          </Link>
          ）</li>
        <li>場地保安：閉路電視影像（由場地方按其保安需要收集時適用）</li>
      </ul>
      <p className="mt-3">
        出生日期／月份如屬自選欄位，僅用於合資格優惠或年齡核實；不提供不會影響基本預約功能（除非該服務依法或場規要求核實年齡）。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">3. 用途</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>建立及管理會員帳戶、身份核實與保安</li>
        <li>處理預約、積分充值、活動／比賽報名及相關通知（電郵／WhatsApp 等）</li>
        <li>客戶支援、爭議處理、防欺詐與合規</li>
        <li>在取得同意後進行直接促銷（見第 5 節）</li>
        <li>改善平台穩定度與用戶體驗（在同意範圍內使用分析工具）</li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">4. 披露與第三方</h2>
      <p className="mb-3">我們不會出售您的個人資料。僅在以下情況披露：</p>
      <ul className="list-disc pl-5 space-y-2">
        <li>為完成預約而提供予相關聯盟場地營運者</li>
        <li>支付、雲端託管、訊息、身份登入（例如 Google 登入）等服務供應商（受保密及合約約束）</li>
        <li>法律、監管或執法要求</li>
        <li>業務重組／轉讓時，在適用法律允許下移交</li>
      </ul>
      <p className="mt-3">
        已知第三方技術詳情見 Cookie 政策及{' '}
        <Link to={LEGAL_PATHS.safeguards} className="underline text-pickcourt-navy">
          保障與合規
        </Link>
        。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">5. 直接促銷與取消訂閱</h2>
      <p>
        除非您明確同意（例如註冊時勾選），我們不會將您的姓名、電話或電郵用於直接促銷。您可隨時免費取消：
      </p>
      <ul className="list-disc pl-5 space-y-2 mt-3">
        <li>
          電郵：
          <a href={PLATFORM_OPERATOR.unsubscribeMailto} className="underline text-pickcourt-navy ml-1">
            申請取消直銷
          </a>
        </li>
        <li>
          或電郵至{' '}
          <a href={`mailto:${PLATFORM_OPERATOR.privacyEmail}`} className="underline text-pickcourt-navy">
            {PLATFORM_OPERATOR.privacyEmail}
          </a>
        </li>
      </ul>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">6. 兒童資料</h2>
      <p>
        本服務主要面向 18 歲或以上用戶。未滿 18
        歲人士須在父母或法定監護人同意及監督下方可註冊或使用。我們不會故意在未獲監護人同意下收集兒童個人資料；一經發現會採取刪除或其他適當措施。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">7. 您的權利（查閱、改正、刪除）</h2>
      <p className="mb-3">按《個人資料（私隱）條例》，您可要求：</p>
      <ul className="list-disc pl-5 space-y-2">
        <li>查閱或改正我們持有的個人資料</li>
        <li>退出直接促銷</li>
        <li>
          申請刪除帳戶／個人資料（法律另有規定須保留者除外），可透過{' '}
          <a href={PLATFORM_OPERATOR.deleteDataMailto} className="underline text-pickcourt-navy">
            申請刪除資料
          </a>
        </li>
      </ul>
      <p className="mt-3">
        我們會在合理可行時間內處理。帳戶刪除後，剩餘積分一般不可兌現，詳見{' '}
        <Link to={LEGAL_PATHS.refund} className="underline text-pickcourt-navy">
          退款政策
        </Link>
        。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">8. 保安與保存</h2>
      <p>
        我們採取合理技術及管理措施保護資料。資料保存時間以達至收集目的所需為限，並遵守法律要求的最短／最長保存期。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">9. 政策更新</h2>
      <p>
        我們可不時更新本政策，並於本頁公布。重大變更會以合理方式提示。繼續使用服務即表示您知悉更新後的內容（依法需重新取得同意者除外）。
      </p>
    </section>

    <section>
      <h2 className="text-xl font-bold text-pickcourt-navy mb-3">10. 聯絡我們</h2>
      <p>
        私隱查詢請電郵{' '}
        <a href={`mailto:${PLATFORM_OPERATOR.privacyEmail}`} className="underline text-pickcourt-navy">
          {PLATFORM_OPERATOR.privacyEmail}
        </a>
        。適用法律：{PLATFORM_OPERATOR.jurisdiction}。
      </p>
    </section>
  </LegalPageShell>
  );
};

export default Privacy;
