// Everyday Indonesian street frontage: shop signs, minimarkets, workshops, food stalls and mosques.
// OSM rarely tags small shops in Indonesian kampung, so most uses are assigned deterministically from
// the building's OSM id and its street. They are illustrative, not surveyed businesses. Names are generic.
export const SIGN_COLUMNS=4,SIGN_ROWS=8;
export const SIGNS=[
 {text:'MINIMARKET',sub:'BUKA 24 JAM',bg:'#1d5aa6',fg:'#ffffff',stripe:'#e5322d'},
 {text:'BENGKEL MOTOR',sub:'SERVIS · GANTI OLI',bg:'#f2c230',fg:'#1f2a30'},
 {text:'TAMBAL BAN',sub:'PRESS · NITROGEN',bg:'#262b2f',fg:'#f5d33b'},
 {text:'WARUNG MAKAN',sub:'NASI · LAUK · ES TEH',bg:'#2f7d4f',fg:'#fff6d8'},
 {text:'MASJID AL-IKHLAS',sub:'MARI SHOLAT BERJAMAAH',bg:'#215c45',fg:'#f3e5b0'},
 {text:'MASJID AN-NUR',sub:'MARI SHOLAT BERJAMAAH',bg:'#215c45',fg:'#f3e5b0'},
 {text:'TOKO KELONTONG',sub:'SUMBER REJEKI',bg:'#c0392b',fg:'#fff7e6'},
 {text:'APOTEK SEHAT',sub:'OBAT · VITAMIN',bg:'#1f8f6a',fg:'#ffffff'},
 {text:'KONTER PULSA',sub:'PAKET DATA · SERVIS HP',bg:'#e6573a',fg:'#ffffff'},
 {text:'FOTOKOPI',sub:'PRINT · JILID · ATK',bg:'#f3f0e4',fg:'#1f3d78'},
 {text:'LAUNDRY KILAT',sub:'CUCI · SETRIKA',bg:'#3a9bd9',fg:'#ffffff'},
 {text:'BAKSO MALANG',sub:'MIE AYAM · ES CAMPUR',bg:'#d63c2f',fg:'#ffe9a8'},
 {text:'SOTO AYAM',sub:'KHAS LAMONGAN',bg:'#f4c542',fg:'#7a2318'},
 {text:'TOKO BANGUNAN',sub:'SEMEN · CAT · BESI',bg:'#1e4d8c',fg:'#ffd84a'},
 {text:'PANGKAS RAMBUT',sub:'DEWASA · ANAK',bg:'#f6f1e3',fg:'#b3262c'},
 {text:'SATE MADURA',sub:'AYAM · KAMBING',bg:'#7b2d1d',fg:'#ffe3a1'},
 {text:'PECEL LELE',sub:'LELE · AYAM · TEMPE',bg:'#f1e6c8',fg:'#a1281e'},
 {text:'RUMAH MAKAN',sub:'MASAKAN PADANG',bg:'#b8282e',fg:'#ffe07a'},
 {text:'TOKO BUKU',sub:'ALAT TULIS · KITAB',bg:'#24466e',fg:'#ffffff'},
 {text:'KLINIK PRATAMA',sub:'UMUM · GIGI · KIA',bg:'#ffffff',fg:'#13865d'},
 {text:'WARUNG KOPI',sub:'KOPI · GORENGAN',bg:'#4a2f22',fg:'#f6d9a8'},
 {text:'TOKO OLEH-OLEH',sub:'KHAS SURABAYA',bg:'#e88a2a',fg:'#ffffff'},
 {text:'MADRASAH',sub:'DINIYAH AWALIYAH',bg:'#1c6b4a',fg:'#ffffff'},
 {text:'SEKOLAH DASAR',sub:'NEGERI',bg:'#b52b2b',fg:'#ffffff'},
 {text:'POS RONDA',sub:'RT 03 / RW 05',bg:'#e9e3cf',fg:'#264b3a'},
 {text:'TOKO KAIN',sub:'BATIK · SARUNG · PECI',bg:'#6a2c70',fg:'#ffe7a0'},
 {text:'ES DAWET',sub:'SEGAR · MANIS',bg:'#4fae6c',fg:'#ffffff'},
 {text:'PERCETAKAN',sub:'UNDANGAN · BANNER',bg:'#2a2a2a',fg:'#7fd3ff'},
 {text:'TOKO SEPEDA',sub:'SPAREPART MOTOR',bg:'#1d7fb8',fg:'#fff3c4'},
 {text:'NASI GORENG',sub:'MALAM HARI',bg:'#d8462c',fg:'#fff1cc'},
 {text:'TOKO EMAS',sub:'PERHIASAN',bg:'#8c1d1d',fg:'#f5d36b'},
 {text:'TPQ AL-HIDAYAH',sub:'TAMAN PENDIDIKAN AL-QURAN',bg:'#1f6f5a',fg:'#fff8dc'},
];
export const SIGN_INDEX=Object.fromEntries(SIGNS.map((s,i)=>[s.text,i]));
const RUKO=['TOKO KELONTONG','APOTEK SEHAT','KONTER PULSA','FOTOKOPI','LAUNDRY KILAT','BAKSO MALANG','SOTO AYAM','TOKO BANGUNAN','PANGKAS RAMBUT','SATE MADURA','PECEL LELE','RUMAH MAKAN','TOKO BUKU','KLINIK PRATAMA','WARUNG KOPI','TOKO OLEH-OLEH','TOKO KAIN','ES DAWET','PERCETAKAN','TOKO SEPEDA','NASI GORENG','TOKO EMAS','TAMBAL BAN'];
export function hashId(id){let h=(Number(id)||0)>>>0;h=Math.imul(h^(h>>>16),2246822507)>>>0;h=Math.imul(h^(h>>>13),3266489909)>>>0;return (h^(h>>>16))>>>0;}

// The UV rectangle of a sign in the atlas texture.
export function signUv(index){const col=index%SIGN_COLUMNS,row=Math.floor(index/SIGN_COLUMNS);return {u0:col/SIGN_COLUMNS,u1:(col+1)/SIGN_COLUMNS,v0:1-(row+1)/SIGN_ROWS,v1:1-row/SIGN_ROWS};}

// Choose what a building is, from its OSM tag, size and the street it faces.
export function shopFor(building,frontage){
 const kind=String(building.kind||''),h=hashId(building.osmId),area=(building.width||0)*(building.length||0);
 if(/mosque|religious|musholla|mushola/.test(kind)||(area>180&&area<2200&&h%53===0))return {type:'masjid',sign:h%2?'MASJID AL-IKHLAS':'MASJID AN-NUR'};
 if(!frontage||frontage.gap>9)return null;
 const main=frontage.width>=6.5||/primary|secondary|trunk/.test(frontage.kind||'');
 if(/school/.test(kind))return {type:'shop',sign:h%2?'SEKOLAH DASAR':'MADRASAH'};
 if(main&&area>70&&area<900&&h%17===0)return {type:'minimarket',sign:'MINIMARKET'};
 if(area<600&&frontage.gap<6&&h%29===0)return {type:'bengkel',sign:h%3?'BENGKEL MOTOR':'TAMBAL BAN'};
 if(area<260&&h%14===0)return {type:'warung',sign:h%5?'WARUNG MAKAN':'WARUNG KOPI'};
 if(/retail|commercial|shop/.test(kind)||(main&&h%3!==0)||(!main&&h%9===0))return {type:'shop',sign:RUKO[h%RUKO.length],awning:h%4!==0};
 if(h%97===0)return {type:'shop',sign:area<90?'POS RONDA':'TPQ AL-HIDAYAH'};
 return null;
}

// The building edge that faces the street most directly, with an outward normal towards the street.
export function buildingFrontage(polygon,surfaceAt){
 let best=null;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],length=Math.hypot(b.x-a.x,b.z-a.z);if(length<3)continue;
  const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2},s=surfaceAt(mid);if(!s)continue;
  const gap=s.distance-s.width/2;if(best&&gap>=best.gap)continue;
  let nx=(b.z-a.z)/length,nz=-(b.x-a.x)/length;if(nx*(s.x-mid.x)+nz*(s.z-mid.z)<0){nx=-nx;nz=-nz;}
  best={a,b,mid,length,nx,nz,gap,width:s.width,kind:s.road?.kind};
 }
 return best;
}
