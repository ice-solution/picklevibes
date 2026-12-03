import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalPageShell from '../components/Legal/LegalPageShell';
import { LEGAL_PATHS, PLATFORM_OPERATOR } from '../constants/platformLegal';

const items: Array<{ title: string; body: React.ReactNode }> = [
  {
    title: '隱私權政策',
    body: (
      <>
        已公開於{' '}
        <Link to={LEGAL_PATHS.privacy} className="underline text-pickcourt-navy">
          /privacy
        </Link>
        ，涵蓋收集目的、披露、兒童資料、刪除與取消直銷。
      </>
    ),
  },
  {
    title: '服務條款',
    body: (
      <>
        已公開於{' '}
        <Link to={LEGAL_PATHS.terms} className="underline text-pickcourt-navy">
          /terms
        </Link>
        。
      </>
    ),
  },
  {
    title: '退款政策',
    body: (
      <>
        已公開於{' '}
        <Link to={LEGAL_PATHS.refund} className="underline text-pickcourt-navy">
          /refund
        </Link>
        ；結帳前亦會展示場地取消須知。
      </>
    ),
  },
  {
    title: 'Cookie 政策與同意視窗',
    body: (
      <>
        政策見{' '}
        <Link to={LEGAL_PATHS.cookies} className="underline text-pickcourt-navy">
          /cookies
        </Link>
        。網站提供同意視窗，預設不強迫接受非必要 Cookie。
      </>
    ),
  },
  {
    title: '表單同意勾選',
    body: '註冊須主動勾選同意服務條款與私隱政策，以及確認年齡／監護人同意；直銷通訊為可選且預設不勾選。',
  },
  {
    title: '不收多餘資料',
    body: '註冊與預約只要求提供服務所需欄位（例如姓名、電郵、電話）；自選資料會標明用途。',
  },
  {
    title: '檢查第三方 SDK',
    body: 'Cookie 政策列明身份登入、支付、訊息與託管等類別；我們只接入營運所需服務。',
  },
  {
    title: '移除誘導設計（Dark Patterns）',
    body: '同意選項清楚可拒；不會預先勾選直銷或「接受全部 Cookie」。取消／費用規則於確認前展示。',
  },
  {
    title: '移除隱藏費用',
    body: '應付積分／金額於確認前顯示；場地清潔費等額外收費於場地須知列明。見退款政策。',
  },
  {
    title: '移除假評論／沒根據說法',
    body: '禁止虛假評價與誤導宣稱；用戶內容可被移除。行銷數字如屬示例會如實標示。',
  },
  {
    title: '圖片替代文字（Alt Text）',
    body: '品牌標誌與主要資訊圖像應附有描述性替代文字，供輔助技術讀取。',
  },
  {
    title: '文字背景對比',
    body: '法律與主要介面以高對比文字為目標（正文對淺色背景），避免低對比灰字作為唯一資訊。',
  },
  {
    title: '支持鍵盤操作',
    body: '主要連結與同意按鈕提供可見焦點環，可用 Tab／Enter 操作。',
  },
  {
    title: '公司資訊',
    body: (
      <>
        頁尾及各法律頁標示營運名稱、網站與聯絡電郵（{PLATFORM_OPERATOR.email}）。
      </>
    ),
  },
  {
    title: '兒童資料要同意',
    body: '未滿 18 歲須監護人同意；私隱政策另有專節。註冊需確認已滿 18 歲或已獲監護人同意。',
  },
  {
    title: '取消訂閱連結',
    body: (
      <>
        私隱政策及會員資料頁提供{' '}
        <a href={PLATFORM_OPERATOR.unsubscribeMailto} className="underline text-pickcourt-navy">
          取消直銷
        </a>{' '}
        電郵連結。
      </>
    ),
  },
  {
    title: '字型／圖片授權',
    body: '平台使用之字型、圖示庫與品牌圖像應具備適當授權或為自有資產；第三方素材不得未授權使用。',
  },
  {
    title: '可申請刪除資料',
    body: (
      <>
        可電郵{' '}
        <a href={PLATFORM_OPERATOR.deleteDataMailto} className="underline text-pickcourt-navy">
          申請刪除帳戶／個人資料
        </a>
        ；我們會在合理時間處理（法律規定須保留除外）。
      </>
    ),
  },
];

const LegalSafeguards: React.FC = () => {
  const { t } = useTranslation();
  return (
  <LegalPageShell
    title={t('pc.legalPages.safeguardsTitle')}
    description={t('pc.legalPages.safeguardsDesc')}
    path={LEGAL_PATHS.safeguards}
  >
    {/* 內文暫維持繁體中文 */}
    <section>
      <p>
        本頁彙整隱私、條款、退款、Cookie、同意機制、無障礙與資料權利等措施，方便用戶與合作場地查閱。詳細條文以各專頁為準。
      </p>
    </section>

    <ol className="space-y-6">
      {items.map((item, index) => (
        <li key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base sm:text-lg font-bold text-pickcourt-navy">
            <span className="text-pickcourt-gold mr-2 tabular-nums">{String(index + 1).padStart(2, '0')}</span>
            {item.title}
          </h2>
          <p className="mt-2 text-slate-700 leading-relaxed">{item.body}</p>
        </li>
      ))}
    </ol>
  </LegalPageShell>
  );
};

export default LegalSafeguards;
