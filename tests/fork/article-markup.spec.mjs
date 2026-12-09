// What the article editor keeps of markup its schema doesn't know, in articles that weren't written with it
// (uploaded, imported, written by other tools). The fork's editor accepts any element and attribute,
// as articles were before they went through TinyMCE's parser: upstream's drops them.
import { test, expect } from '../../src/fixtures.mjs';
import { articleScene, openArticle, saveArticle } from '../../src/articles.mjs';

// Story's panels need more room than Explorer alone.
test.use({ viewport: { width: 1280, height: 800 } });

test.describe('article markup', { tag: '@pending:fix-article-media' }, () => {
  test('keeps markup the editor doesn\'t know of', async ({ site, page, mountStory }) => {
    articleScene(site, '<p>An icon <svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"></circle></svg></p>'
      + '<p><math><mi>x</mi><mo>=</mo><mn>2</mn></math></p>'
      + '<p><i class="icon-star"></i> rated <span class="badge"></span> <b>bold</b> <i>italic</i></p>'
      + '<p><model-viewer src="cube.glb" camera-controls></model-viewer></p>'
      + '<p id="interactive" onclick="this.classList.toggle(\'open\')">Click</p><script>document.title = "article";</script>');
    const { toolbar } = await openArticle(page, mountStory);

    const saved = await saveArticle(site, toolbar);

    for (const markup of [
      '<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"></circle></svg>',
      '<math><mi>x</mi><mo>=</mo><mn>2</mn></math>',
      '<i class="icon-star"></i>',
      '<span class="badge"></span>',
      '<b>bold</b>',
      '<i>italic</i>',
      '<model-viewer src="cube.glb" camera-controls=""></model-viewer>',
      'onclick="this.classList.toggle(\'open\')"',
      '<script>document.title = "article";</script>',
    ]) expect.soft(saved).toContain(markup);
  });
});
