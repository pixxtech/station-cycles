import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../context/StoreContext';
import { catHref, docHref } from '../utils/links';
import { setSeoMeta } from '../utils/seo';

function CategoryTree({ categories }) {
  return (
    <ul>
      {categories.map((cat) => (
        <li key={cat._id}>
          <Link to={catHref(cat)}>{cat.name}</Link>
          {cat.children?.length > 0 && <CategoryTree categories={cat.children} />}
        </li>
      ))}
    </ul>
  );
}

/** Old CubeCart site map (index.php?_a=viewmap): every category, then every information page. */
export default function SiteMapPage() {
  const { homeData } = useStore();
  const categories = homeData?.sidebarCategories || [];
  const docs = homeData?.docs || [];

  useEffect(() => {
    setSeoMeta({ title: 'Site Map', canonicalPath: '/index.php?_a=viewmap' });
  }, []);

  return (
    <Layout>
      <div className="ec-sitemap SiteMap">
        <h1 className="ec-page-title">Site Map</h1>
        <div className="content">
          <CategoryTree categories={categories} />
          <ul>
            {docs.map((doc) => (
              <li key={doc._id}>
                <Link to={docHref(doc)}>{doc.title}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Layout>
  );
}
