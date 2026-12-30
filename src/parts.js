// Names and explanations. Numbers come from calibre.js so they cannot drift apart.
import { GEARS as G, ratios, BEAT_HZ, ESCAPE_TEETH } from './calibre.js';

const r = ratios();
const teeth = (a, b) => `톱니 ${G[a].teeth}개 → ${G[b].teeth}개`;

export const PARTS = [
  {
    id: 'barrel',
    also: ['ratchet'],
    name: '태엽통',
    text: `감아 둔 태엽이 시계 전체를 돌리는 힘입니다. ${r.barrelHours}시간에 한 바퀴 돕니다.`,
    figure: teeth('barrel', 'centrePinion'),
  },
  {
    id: 'centre',
    name: '중심 바퀴',
    text: '한 시간에 한 바퀴. 분침이 이 축에 달려 있습니다.',
    figure: teeth('centreWheel', 'thirdPinion'),
  },
  {
    id: 'third',
    name: '세 번째 바퀴',
    text: '빠르기를 한 번 더 올려 캐리지에 넘깁니다. 7분 30초에 한 바퀴 돕니다.',
    figure: teeth('thirdWheel', 'cagePinion'),
  },
  {
    id: 'fixed',
    name: '고정 바퀴',
    text: '이 톱니만은 돌지 않습니다. 캐리지가 그 둘레를 돌기 때문에 탈진 바퀴가 구릅니다.',
    figure: teeth('fixedWheel', 'escapePinion'),
  },
  {
    id: 'cageLower',
    also: ['cageUpper', 'seconds'],
    name: '캐리지',
    text: '탈진기와 균형 바퀴를 통째로 싣고 1분에 한 바퀴 돕니다. 자세 때문에 생기는 오차를 골고루 나누려는 장치입니다. 파란 바늘은 초침입니다.',
    figure: '1분에 1바퀴',
  },
  {
    id: 'escapeWheel',
    also: ['escapePinion'],
    name: '탈진 바퀴',
    text: `레버가 놓아줄 때마다 톱니 반 칸씩만 나아갑니다. 캐리지가 한 바퀴 도는 동안 ${r.escapePerCageTurn}바퀴 돕니다.`,
    figure: `톱니 ${ESCAPE_TEETH}개`,
  },
  {
    id: 'lever',
    also: ['escapeCock'],
    name: '레버와 루비',
    text: '루비 두 개가 번갈아 탈진 바퀴를 잡았다 놓습니다. 똑딱 소리가 여기서 납니다.',
    figure: '좌우 5도씩',
  },
  {
    id: 'balance',
    also: ['roller'],
    name: '균형 바퀴',
    text: `좌우로 270도씩 흔들리며 시간을 셉니다. 1초에 ${BEAT_HZ}번 오갑니다.`,
    figure: `한 시간에 ${r.beatsPerHour.toLocaleString('en-US')}번 똑딱`,
  },
  {
    id: 'hairspring',
    name: '헤어스프링',
    text: '균형 바퀴를 가운데로 되돌리는 얇은 용수철입니다. 숨 쉬듯 감겼다 풀립니다.',
    figure: '9바퀴 감김',
  },
  {
    id: 'hourWheel',
    also: ['minuteWheel', 'cannon'],
    name: '시침 바퀴',
    text: '분침이 열두 바퀴 돌 때 시침이 한 바퀴 돌게 줄여 줍니다.',
    figure: `${r.minuteToHour.toFixed(0)}분의 1`,
  },
  {
    id: 'dial',
    also: ['hourHand', 'minuteHand'],
    name: '문자판과 바늘',
    text: '시침과 분침은 톱니와 정확히 이어져 있어 시각을 바꾸면 톱니도 함께 돕니다.',
    figure: '',
  },
  {
    id: 'bridge',
    also: ['plate'],
    name: '브리지와 판',
    text: '축들을 제자리에 붙잡는 뼈대입니다. 붉은 점은 축을 받치는 루비입니다.',
    figure: '',
  },
];

export const ownerOf = (id) => PARTS.find((p) => p.id === id || (p.also || []).includes(id));
