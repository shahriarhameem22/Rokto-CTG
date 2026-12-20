/* One matching set of illustrations: navy outlines, red accents, rounded shapes. */
const line = { fill: "none", stroke: "#171B25", strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" };
const Frame = ({ children, box = "0 0 200 150" }) => <svg viewBox={box} className="art" aria-hidden="true">{children}</svg>;
const Drop = ({ x, y, s = 1, fill = "#DC2626" }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-24C0-24-17-3-17 9a17 17 0 0 0 34 0C17-3 0-24 0-24Z" fill={fill} />;

export const ArtRegister = () => (
  <Frame><rect x="52" y="14" width="96" height="122" rx="16" {...line} style={{ fill: "#fff" }} />
    <circle cx="100" cy="52" r="15" {...line} /><path d="M74 92a26 26 0 0 1 52 0" {...line} /><path d="M76 113h48" {...line} stroke="#DC2626" /></Frame>
);
export const ArtVerify = () => (
  <Frame><path d="M100 14l46 17v38c0 33-20 54-46 66-26-12-46-33-46-66V31Z" {...line} style={{ fill: "#fff" }} /><path d="M79 73l15 16 29-32" {...line} stroke="#DC2626" strokeWidth="8" /></Frame>
);
export const ArtMatch = () => (
  <Frame><path d="M22 118c34 14 50-18 78-18s44 30 78 12" {...line} strokeDasharray="2 13" />
    <path d="M62 96S34 68 34 46a28 28 0 0 1 56 0c0 22-28 50-28 50Z" {...line} style={{ fill: "#fff" }} /><Drop x={62} y={48} s={0.72} />
    <path d="M144 92s-22-22-22-40a22 22 0 0 1 44 0c0 18-22 40-22 40Z" {...line} style={{ fill: "#fff" }} /><circle cx="144" cy="52" r="7" fill="#171B25" /></Frame>
);
export const ArtConnect = () => (
  <Frame><circle cx="46" cy="78" r="15" {...line} style={{ fill: "#fff" }} /><path d="M18 130a28 28 0 0 1 56 0" {...line} /><circle cx="154" cy="78" r="15" {...line} style={{ fill: "#fff" }} /><path d="M126 130a28 28 0 0 1 56 0" {...line} />
    <path d="M70 14h60a13 13 0 0 1 13 13v22a13 13 0 0 1-13 13h-20l-10 12-10-12H70a13 13 0 0 1-13-13V27a13 13 0 0 1 13-13Z" {...line} style={{ fill: "#fff" }} /><Drop x={100} y={42} s={0.72} /></Frame>
);
export const ArtPrivacy = () => (
  <Frame box="0 0 260 220"><rect x="38" y="20" width="118" height="156" rx="16" {...line} style={{ fill: "#fff" }} /><path d="M62 58h70M62 84h70M62 110h38" {...line} />
    <path d="M164 72l54 19v42c0 37-23 59-54 72-31-13-54-35-54-72V91Z" {...line} style={{ fill: "#F8FAFC" }} /><rect x="140" y="130" width="48" height="38" rx="8" fill="#DC2626" /><path d="M149 130v-11a15 15 0 0 1 30 0v11" {...line} stroke="#DC2626" strokeWidth="7" /><circle cx="164" cy="148" r="5" fill="#fff" /></Frame>
);
export const ArtAlert = () => (
  <Frame box="0 0 280 200"><rect x="62" y="8" width="156" height="240" rx="26" {...line} style={{ fill: "#fff" }} /><path d="M120 28h40" {...line} />
    <rect x="18" y="58" width="244" height="92" rx="20" {...line} style={{ fill: "#fff" }} /><Drop x={66} y={108} s={1.55} /><path d="M112 92h84M112 118h52" {...line} /><circle cx="248" cy="62" r="17" fill="#DC2626" /><path d="M248 53v10M248 70v.5" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></Frame>
);
export const ChatIcon = ({ size = 34 }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true"><path d="M24 5c11 0 19 7 19 17s-8 17-19 17c-2 0-4 0-6-1l-9 5 2-9c-4-3-6-7-6-12C5 12 13 5 24 5Z" fill="#fff" /><path d="M24 12s-7.500 8.500-7.500 13.500a7.500 7.500 0 0 0 15 0C31.500 20.500 24 12 24 12Z" fill="#DC2626" /></svg>
);
export const Logo = () => <svg viewBox="0 0 32 40" width="24" height="30" aria-hidden="true"><path d="M16 1S2 17 2 25a14 14 0 0 0 28 0C30 17 16 1 16 1Z" fill="#DC2626" /><path d="M8 25a8 8 0 0 0 5 7.500" fill="none" stroke="#FCA5A5" strokeWidth="2.800" strokeLinecap="round" /></svg>;

export function HeroDrop({ group }) {
  return (
    <svg viewBox="0 0 520 600" className="hero-drop" role="img" aria-label={group}>
      <defs><clipPath id="drop"><path d="M260 24C260 24 94 226 94 340a166 166 0 0 0 332 0C426 226 260 24 260 24Z" /></clipPath></defs>
      <circle cx="260" cy="338" r="250" fill="#1E2431" /><circle cx="260" cy="338" r="208" fill="#272E3E" />
      <g clipPath="url(#drop)"><rect width="520" height="540" fill="#F87171" />
        <path className="wave" d="M0 196Q50 170 100 196T200 196T300 196T400 196T500 196T600 196T700 196T800 196V540H0Z" fill="#EF4444" />
        <path d="M0 232Q65 258 130 232T260 232T390 232T520 232V540H0Z" fill="#DC2626" /></g>
      <path d="M136 356a126 126 0 0 0 68 100" fill="none" stroke="#FCA5A5" strokeWidth="13" strokeLinecap="round" />
      <text x="260" y="396" textAnchor="middle" fill="#fff" fontSize={group.length > 2 ? 112 : 138} fontWeight="800" letterSpacing="-5">{group}</text>
    </svg>
  );
}
