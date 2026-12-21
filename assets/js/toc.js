(function () {
  var article = document.querySelector('article');
  if (!article) return;
  var headings = article.querySelectorAll('h1[id], h2[id]');
  if (headings.length < 3) return;

  var nav = document.createElement('nav');
  nav.className = 'toc';
  nav.setAttribute('aria-label', 'Contents');
  var list = document.createElement('ul');
  var entries = [];

  headings.forEach(function (h) {
    var li = document.createElement('li');
    li.className = 'toc-' + h.tagName.toLowerCase();
    var a = document.createElement('a');
    a.href = '#' + h.id;
    a.textContent = h.textContent;
    li.appendChild(a);
    list.appendChild(li);
    entries.push({ heading: h, link: a });
  });

  nav.appendChild(list);
  article.insertBefore(nav, article.firstChild);

  var current = null;
  function update() {
    var next = entries[0];
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].heading.getBoundingClientRect().top <= 80) next = entries[i];
    }
    if (next === current) return;
    if (current) current.link.classList.remove('active');
    next.link.classList.add('active');
    current = next;
    
    var top = next.link.offsetTop, view = list.clientHeight;
    if (list.scrollHeight > view && (top < list.scrollTop || top > list.scrollTop + view - 24)) {
      list.scrollTop = top - view / 2;
    }
  }

  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
