import { useEffect, useState } from 'react';

export default function BlogLink() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const update = () => fetch('/api/blog?view=presence', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => setVisible(Boolean(data?.hasArticles)))
      .catch(() => {});
    update();
    const interval = setInterval(update, 120_000);
    return () => { controller.abort(); clearInterval(interval); };
  }, []);
  return visible ? <a href="/blog">Blog</a> : null;
}
