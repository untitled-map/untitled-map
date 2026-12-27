const en = {
  title: '(no name)',
  hint: 'Tap the map to leave a mark.',
  near: 'Zoom in to see the marks.',
  placed: 'Marked.',
  already: 'There is a mark here already.',
  off: 'Marks go on streets and paths, and in parks.',
  crowded: 'There are many marks around here already.',
  busy: 'That was a lot at once. Please wait a minute.',
  failed: 'That did not work. Please try later.',
  here: 'Where I am',
  lost: 'Could not find your location.',
  outside: 'You are outside this map.',
  leave: 'Leave a mark here',
  unsigned: 'No name is kept.',
  done: 'Already taken care of',
  fades: n => n === 1 ? 'Fades by itself within a day.' : `Fades by itself in ${n} days.`,
  gone: n => `Taken care of in the last 24 hours: ${n}`,
  closer: 'Zoom in',
  farther: 'Zoom out',
  ask: 'About this map',
  about: [
    'Small things that someone could take care of. If you feel like it and it is safe, do one.',
    'Nobody can tell who placed a mark. Stay away from marks in the dark, or where no one else is around. Use this map at your own risk.',
    'This map keeps where a mark is, what it is, and when it fades. It does not keep who placed it or who took care of it.',
    'If a mark bothers you, tap it and choose “Already taken care of”. It goes away.'
  ],
  contact: 'Contact',
  close: 'Close',
  kinds: {
    trash: ['Litter', 'Leave needles and broken glass to the city.'],
    drain: ['Leaves on a drain', 'Only what you can reach without stepping into the road, and not during a storm.'],
    glove: ['Something dropped', 'Putting it where it is easy to see is enough.'],
    cart: ['A stray shopping cart', '']
  }
}
const ja = {
  title: '（名前なし）',
  hint: '地図を押すと、印を置けます。',
  near: 'もう少し近づくと、印が見えます。',
  placed: '置きました。',
  already: 'もう印があります。',
  off: '印を置けるのは、道と公園です。',
  crowded: 'この辺りには、もうたくさんの印があります。',
  busy: '続けて押しすぎたようです。1分ほど待ってください。',
  failed: '今はつながりません。またあとで。',
  here: '今いる場所',
  lost: '場所がわかりませんでした。',
  outside: '今いる場所は、この地図の外です。',
  leave: 'ここに印を置く',
  unsigned: '名前は残りません。',
  done: '片づいていた',
  fades: n => `あと${n}日で、自然に消えます。`,
  gone: n => `この24時間に片づいた印：${n}`,
  closer: '近づく',
  farther: '離れる',
  ask: 'この地図について',
  about: [
    'だれかが片づけられる、小さなことの地図です。気が向いて、安全なときに、ひとつどうぞ。',
    'だれが置いた印かは、わかりません。暗いときや、人通りのない所の印には、近づかないでください。この地図は、ご自身の責任でお使いください。',
    'この地図に残るのは、印の場所と種類、消える時刻です。だれが置いたか、だれが片づけたかは残りません。',
    '困る印があれば、その印を押して「片づいていた」を選んでください。消えます。'
  ],
  contact: '連絡先',
  close: '閉じる',
  kinds: {
    trash: ['ゴミ', '針や割れたガラスには触らず、市の窓口へ。'],
    drain: ['排水口の落ち葉', '車道に出ずに届く範囲で。雨の最中はやめておきましょう。'],
    glove: ['落としもの', '見えやすい所に置いておくだけで大丈夫です。'],
    cart: ['戻っていないカート', '']
  }
}
// To add a language, write its words like the ones above and list it here
export const all = { en, ja }
export const language = Object.keys(all).find(l => navigator.language.startsWith(l)) || 'en'
export default all[language]
