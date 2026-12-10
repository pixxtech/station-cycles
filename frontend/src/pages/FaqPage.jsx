import React, { useEffect } from 'react';
import Layout from '../components/Layout';
import faq from '../data/faq.json';
import { setSeoMeta } from '../utils/seo';
import { SITE_URL } from '../utils/links';

export const FAQ_PATH = '/faq/';

function FaqLink({ href, text }) {
  const external = /^https?:/i.test(href);
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>{text}</a>
  );
}

/** Frequently asked questions: answers come only from the shop's own pages (src/data/faq.json). */
export default function FaqPage() {
  useEffect(() => {
    setSeoMeta({
      title: faq.title,
      description: faq.description,
      canonicalPath: FAQ_PATH,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        url: `${SITE_URL}${FAQ_PATH}`,
        mainEntity: faq.items.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a }
        }))
      }
    });
  }, []);

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Frequently Asked Questions</h1>
      </div>
      <div className="ec-faq">
        {faq.items.map((item) => (
          <section key={item.q} className="ec-faq-item">
            <h2>{item.q}</h2>
            <p>{item.a}</p>
            {item.links?.length > 0 && (
              <p className="ec-faq-links">
                {item.links.map((l, i) => (
                  <React.Fragment key={l.href}>
                    {i > 0 && ' · '}
                    <FaqLink href={l.href} text={l.text} />
                  </React.Fragment>
                ))}
              </p>
            )}
          </section>
        ))}
      </div>
    </Layout>
  );
}
