// The existing information pages are static HTML, so their navigation needs
// its own presence check. No article content or credential reaches this file.
async function updateBlogNavigation() {
  try {
    const response = await fetch('/api/blog?view=presence');
    if (!response.ok) return;
    const { hasArticles } = await response.json();
    for (const navigation of document.querySelectorAll('.planning-main-navigation')) {
      let link = navigation.querySelector('a[href="/blog"]');
      if (hasArticles && !link) {
        link = document.createElement('a');
        link.href = '/blog';
        link.textContent = 'Blog';
        navigation.append(link);
      } else if (!hasArticles && link) {
        link.remove();
      }
    }
  } catch { /* Keep the existing navigation when the blog is unavailable. */ }
}

updateBlogNavigation();
setInterval(updateBlogNavigation, 120_000);
