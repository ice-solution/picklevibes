import React from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO/SEO';

const NotFound: React.FC = () => (
  <>
    <SEO title="找不到頁面 | Picklevibes" description="你要找的頁面不存在。" noindex />
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <p className="text-6xl font-bold text-primary-600 mb-4">404</p>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">找不到頁面</h1>
      <p className="text-gray-600 mb-8">你要找的頁面不存在或已移除。</p>
      <div className="flex flex-wrap gap-3 justify-center">
        <Link to="/" className="rounded-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 px-6">
          返回首頁
        </Link>
        <Link to="/courts" className="rounded-full border-2 border-primary-600 text-primary-700 font-bold py-3 px-6">
          場地及收費
        </Link>
      </div>
    </div>
  </>
);

export default NotFound;
