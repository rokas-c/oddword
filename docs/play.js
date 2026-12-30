// Short standalone examples. No network, accounts or real game state.
const lt = document.documentElement.lang === 'lt';
const rounds = lt ? [
  ['Pica', ['Pluta', 'Sūris', 'Šaukštas', 'Gabalėlis'], 2],
  ['Sniego senis', ['Paplūdimys', 'Morka', 'Šalikas', 'Tirpsta'], 0],
  ['Kinas', ['Ekranas', 'Bilietas', 'Spragėsiai', 'Banglentė'], 3]
] : [
  ['Pizza', ['Crust', 'Cheese', 'Spoon', 'Slice'], 2],
  ['Snowman', ['Beach', 'Carrot', 'Scarf', 'Melts'], 0],
  ['Cinema', ['Screen', 'Ticket', 'Popcorn', 'Surfboard'], 3]
];
const names = ['Mia', 'Leo', 'Ava', 'Kai'];
const choices = [...document.querySelectorAll('.answer')];
const next = document.querySelector('#next');
const feedback = document.querySelector('#feedback');
const hint = feedback.textContent;
let index = 0;
choices.forEach((button, i) => {
  button.addEventListener('click', () => {
    const [word, , odd] = rounds[index];
    choices.forEach((item, k) => {
      item.disabled = true;
      if (k === odd) item.classList.add('yes');
      else if (k === i) item.classList.add('no');
    });
    const lead = i === odd ? (lt ? 'Teisingai!' : 'You got it!') : (lt ? 'Nepataikei!' : 'Not quite!');
    feedback.textContent = lt
      ? lead + ' Žodžio nežinojo ' + names[odd] + '. Slaptas žodis – „' + word + '“.'
      : lead + ' ' + names[odd] + ' was bluffing. The secret word was “' + word + '”.';
    next.textContent = index === rounds.length - 1 ? (lt ? 'Iš naujo' : 'Play again') : (lt ? 'Kitas raundas →' : 'Next round →');
    next.hidden = false;
    next.focus({preventScroll:true});
  });
});
next.addEventListener('click', () => {
  index = (index + 1) % rounds.length;
  choices.forEach((item, i) => {
    item.disabled = false;
    item.classList.remove('yes','no');
    item.querySelector('b').textContent = rounds[index][1][i];
  });
  document.querySelector('#number').textContent = index + 1;
  feedback.textContent = hint;
  next.hidden = true;
  choices[0].focus({preventScroll:true});
});
