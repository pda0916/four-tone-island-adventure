import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import './board.css';

type PawnId = string | number;
type BoardView = 'full' | 'follow' | 'zoom';
export interface BoardTile {
  name: string;
  kind: string;
  region?: string | number;
  art?: string;
  price?: number;
  ownerId?: PawnId;
  level?: number;
}
export interface BoardPlayer {
  id: PawnId;
  name: string;
  character: number;
  color: string;
  position: number;
}
export interface CityBoardProps {
  tiles: BoardTile[];
  players: BoardPlayer[];
  activePlayerId?: PawnId;
  onInspect?: (index: number) => void;
  onArrive?: () => void;
  moving?: { playerId: PawnId; from: number; steps: number; key: number };
  celebration?: PawnId;
  mood?: 'happy' | 'sad' | 'victory';
  preview?: boolean;
  paused?: boolean;
  fast?: boolean;
}

const COLUMNS = 11;
const TILE_W = 120;
const TILE_H = 105;
const PAD = 40;
const WORLD_W = COLUMNS * TILE_W + PAD * 2;
const WORLD_H = COLUMNS * TILE_H + PAD * 2;
const FONT = '"Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const ICON_COLORS = [0x8ecadd, 0xffbb8d, 0xc0a5df, 0x95cc9f, 0xf3c56f, 0x91b5ea];
const SPECIAL_COLORS: Record<string, number> = {
  start: 0x59c7a2, chance: 0xf2ab5f, fate: 0xb09be8, reward: 0xeec258,
  challenge: 0x75c8dc, service: 0x7fa9df,
};
const BUILDING_ART = [
  'convenience', 'toys', 'bakery', 'burger', 'icecream', 'bank',
  'cinema', 'train', 'school', 'hospital', 'aquarium', 'castle',
];

function gridPosition(index: number) {
  if (index <= 10) return { column: index, row: 10 };
  if (index <= 20) return { column: 10, row: 20 - index };
  if (index <= 30) return { column: 30 - index, row: 0 };
  return { column: 0, row: index - 30 };
}

function tileOrigin(index: number) {
  const { column, row } = gridPosition(Phaser.Math.Wrap(index, 0, 40));
  return { x: PAD + column * TILE_W, y: PAD + row * TILE_H };
}

function accent(tile: BoardTile, index: number) {
  if (tile.kind !== 'land') return SPECIAL_COLORS[tile.kind] ?? 0x79bdaf;
  if (typeof tile.region === 'number') return ICON_COLORS[Phaser.Math.Wrap(tile.region, 0, ICON_COLORS.length)];
  // Keep the four sides visually distinct even when callers omit district IDs.
  return ICON_COLORS[Math.floor(index / 10)];
}

function rgb(color: string) {
  try { return Phaser.Display.Color.ValueToColor(color).color; }
  catch { return 0x43768f; }
}

function polygon(g: Phaser.GameObjects.Graphics, color: number, coords: number[][], alpha = 1) {
  g.fillStyle(color, alpha).fillPoints(coords.map(([x,y]) => ({ x, y })), true);
}

function line(g: Phaser.GameObjects.Graphics, color: number, width: number, coords: number[][], alpha = 1) {
  g.lineStyle(width, color, alpha).strokePoints(coords.map(([x,y]) => ({ x, y })));
}

function tree(g: Phaser.GameObjects.Graphics, x: number, y: number, scale = 1, tone = 0x49a373) {
  g.fillStyle(0x356b58, .26).fillEllipse(x + 3 * scale, y, 29 * scale, 11 * scale);
  g.fillStyle(0xa36f47).fillRoundedRect(x - 3 * scale, y - 20 * scale, 6 * scale, 22 * scale, 2 * scale);
  g.fillStyle(tone).fillCircle(x - 6 * scale, y - 22 * scale, 12 * scale);
  g.fillStyle(tone).fillCircle(x + 7 * scale, y - 22 * scale, 11 * scale);
  g.fillStyle(0x8dd384).fillCircle(x, y - 31 * scale, 12 * scale);
  g.fillStyle(0xb7e2a0).fillCircle(x - 3 * scale, y - 34 * scale, 5 * scale);
}

const SHOP_COLORS: Record<string, number> = {
  convenience: 0x65b2c6, toys: 0xba87d2, candy: 0xe782a5, bakery: 0xe28357,
  fruit: 0x79ae66, stationery: 0xf0b26b, market: 0x78b6be,
  burger: 0xdc7753, pizza: 0xe79c52, icecream: 0x83c7d7, cake: 0xef90af,
  drink: 0x78bba2, breakfast: 0xead181, cinema: 0x8c83c8, wheel: 0xb285c9,
  park: 0x71b17c, zoo: 0xbead6e, aquarium: 0x6bb7d1, camp: 0x87b06a,
  train: 0x879ebf, gems: 0xaa88d6, castle: 0xd596d4,
  school: 0xe2a66b, library: 0xb392d0, hospital: 0xe58496,
  post: 0x70b9bb, police: 0x6d98c8, shop: 0x9c9ed6,
};

function chest(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number) {
  g.fillStyle(0x9b6133).fillRoundedRect(x - width / 2, y - 17, width, 18, 3);
  g.fillStyle(0xf1b94d).fillRoundedRect(x - width / 2, y - 22, width, 11, 4);
  g.fillStyle(0xffdb78).fillRect(x - width / 2, y - 14, width, 3);
  g.fillStyle(0xffda73).fillRect(x - 3, y - 14, 6, 10);
  g.fillStyle(0x79462e).fillCircle(x, y - 10, 2);
}

function wheel(g: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, color: number) {
  line(g, 0xe9a467, 3, [[x - radius * .7, y + radius + 4], [x, y], [x + radius * .7, y + radius + 4]]);
  g.fillStyle(0xfff7d3).fillCircle(x, y, radius);
  g.lineStyle(3, color).strokeCircle(x, y, radius);
  for (let i = 0; i < 8; i++) {
    const radial = Phaser.Math.DegToRad(i * 45);
    const px = x + Math.cos(radial) * radius, py = y + Math.sin(radial) * radius;
    line(g, color, 1.15, [[x, y], [px, py]]);
    g.fillStyle(i % 2 ? 0xf3b956 : 0xe98e9e).fillRoundedRect(px - 3, py - 3, 6, 6, 2);
  }
  g.fillStyle(color).fillCircle(x, y, radius * .17);
}

function sign(g: Phaser.GameObjects.Graphics, art: string, x: number, y: number) {
  if (art === 'hospital' || art === 'convenience') {
    g.fillStyle(art === 'hospital' ? 0xe77587 : 0x3a9c83).fillRect(x - 2, y - 5, 4, 11).fillRect(x - 5, y - 2, 10, 4);
  } else if (art === 'gems') {
    polygon(g, 0xb886d7, [[x-6,y-1],[x-3,y-5],[x+3,y-5],[x+6,y-1],[x,y+6]]);
    polygon(g, 0xddb8ed, [[x-3,y-5],[x+2,y-5],[x+2,y+2],[x,y+6],[x-1,y+1]]);
  } else if (art === 'post') {
    g.fillStyle(0xd78463).fillRoundedRect(x-6,y-4,12,8,2);
    line(g, 0xfff4d3, 1, [[x-5,y-3],[x,y],[x+5,y-3]]);
  } else if (art === 'school' || art === 'library' || art === 'stationery') {
    polygon(g, 0x7586c4, [[x-6,y-5],[x,y-2],[x+6,y-5],[x+6,y+3],[x,y+6],[x-6,y+3]]);
    line(g, 0xfff6ce, 1, [[x,y-2],[x,y+5]]);
  } else if (art === 'fruit') {
    g.fillStyle(0xe77c65).fillCircle(x, y + 1, 5);
    g.fillStyle(0x78ae69).fillEllipse(x+2,y-4,6,3);
  } else if (art === 'burger') {
    g.fillStyle(0xdb9545).fillRoundedRect(x-6,y-5,12,4,2).fillRoundedRect(x-6,y+2,12,4,2);
    g.fillStyle(0x74a86c).fillRect(x-6,y-1,12,3);
  } else if (art === 'pizza') {
    polygon(g, 0xe6a64f, [[x-6,y-4],[x+6,y-4],[x,y+7]]);
    g.fillStyle(0xd76f57).fillCircle(x-2,y-1,1.5).fillCircle(x+2,y+1,1.5).fillCircle(x,y+3,1.5);
  } else if (art === 'cinema') {
    g.fillStyle(0x7e80b4).fillRoundedRect(x-6,y-5,12,10,2);
    polygon(g, 0xffedbe, [[x-2,y-3],[x+3,y],[x-2,y+3]]);
  } else {
    g.fillStyle(0xf1ba64).fillCircle(x,y,4.5);
    g.fillStyle(0xffe8a8).fillCircle(x-1.5,y-1,2);
  }
}

function storefront(g: Phaser.GameObjects.Graphics, tile: BoardTile, x: number, y: number, level: number, base: number) {
  const art = tile.art || '';
  const color = SHOP_COLORS[art] ?? base;
  const lineHeight = Math.max(0, level - 1);
  const w = 40 + lineHeight * 6;
  const h = 15 + lineHeight * 6;
  const x0 = x - w / 2, x1 = x + w / 2, top = y - h;
  g.fillStyle(0x586a59, .22).fillEllipse(x + 4,y + 3,w + 22,12);
  polygon(g, 0xd6b188, [[x0,top],[x1,top],[x1,y],[x0,y]]);
  polygon(g, 0xb68f75, [[x1,top],[x1+10,top-5],[x1+10,y-5],[x1,y]]);
  g.fillStyle(0xe8c7a2).fillRect(x0+2,top+4,w-4,h-4);
  const roofRise = art === 'castle' ? 12 : level >= 3 ? 5 : 8;
  polygon(g, color, [[x0-4,top+1],[x0+5,top-roofRise],[x1+9,top-roofRise],[x1+13,top-4],[x1+3,top+1]]);
  polygon(g, color, [[x0,top],[x1,top],[x1+3,top+5],[x0-3,top+5]]);
  line(g, 0xfff1c8, 1.4, [[x0+5,top-roofRise+1],[x1+8,top-roofRise+1]], .65);
  if (level >= 3) {
    g.fillStyle(0x78b6c0).fillRoundedRect(x0+5, top+8, w-10, 6, 2);
    g.fillStyle(0xe9f6ea).fillRect(x0+8,top+9,4,4).fillRect(x+7,top+9,4,4);
  }
  g.fillStyle(0x7eafbb).fillRoundedRect(x0+4,y-10,11,6,2).fillRoundedRect(x1-14,y-10,10,6,2);
  g.fillStyle(0x65728d).fillRoundedRect(x-5,y-9,10,9,2);
  g.fillStyle(0xfffae0).fillRoundedRect(x-9,top-6,18,12,3);
  sign(g, art, x, top);
  if (level >= 4 || art === 'castle') {
    g.fillStyle(0xd9c0d3).fillRect(x0-3,top-8,9,22).fillRect(x1-4,top-8,9,22);
    polygon(g, color, [[x0-6,top-7],[x0+1,top-20],[x0+9,top-7]]);
    polygon(g, color, [[x1-7,top-7],[x1+1,top-20],[x1+8,top-7]]);
  }
}

function landmark(g: Phaser.GameObjects.Graphics, tile: BoardTile, x: number, y: number, level: number, color: number) {
  const art = tile.art || '';
  if (art === 'wheel' || art === 'spinner') {
    wheel(g, x, y-17, 15 + Math.min(4,level), color);
    if (level > 1) chest(g, x+22,y,13);
  } else if (art === 'chest' || art === 'gems' && tile.kind !== 'land') {
    chest(g,x,y,37);
  } else if (art === 'camp' || art === 'park' || art === 'zoo') {
    polygon(g, 0xe9a66c, [[x-17,y],[x-6,y-26],[x+16,y-1]]);
    polygon(g, 0xc47956, [[x-17,y],[x-6,y-26],[x+1,y]]);
    tree(g,x+18,y-2,.63);
    if (level > 1) storefront(g,tile,x-11,y+1,level,color);
  } else if (art === 'fountain' || art === 'plaza') {
    g.fillStyle(0x94cddc).fillEllipse(x,y-1,48,18);
    g.fillStyle(0xbcebf0).fillEllipse(x,y-3,36,11);
    g.fillStyle(0x6cb7d2).fillRoundedRect(x-2,y-26,4,22,2);
    g.fillStyle(0x96d9e7).fillEllipse(x,y-25,24,6);
    line(g,0xe9fdff,1.5,[[x-9,y-23],[x-14,y-18],[x-16,y-7]]);
    line(g,0xe9fdff,1.5,[[x+9,y-23],[x+14,y-18],[x+16,y-7]]);
  } else if (art === 'start') {
    g.fillStyle(0x60ad8c).fillRoundedRect(x-22,y-27,5,28,2).fillRoundedRect(x+17,y-27,5,28,2);
    g.fillStyle(0xffdd78).fillRoundedRect(x-26,y-31,52,10,3);
    polygon(g,0xe97969,[[x-7,y-13],[x+9,y-13],[x+4,y-18],[x+17,y-9],[x+4,y-1],[x+9,y-6],[x-7,y-6]]);
  } else if (art === 'chance' || art === 'fate' || art === 'math') {
    g.fillStyle(0x50607d,.25).fillRoundedRect(x-15,y-28,34,30,5);
    g.fillStyle(color).fillRoundedRect(x-18,y-31,34,30,6);
    g.lineStyle(1.5, 0xfff7d4).strokeRoundedRect(x-14,y-27,26,22,4);
    g.fillStyle(0xfff7d4).fillRect(x-3,y-21,5,12).fillRect(x-7,y-17,13,4);
    if (art === 'fate') g.fillStyle(0xf5da97).fillCircle(x+15,y-3,4);
  } else if (art === 'bank' || art === 'parking') {
    g.fillStyle(0xccdbe2).fillRect(x-22,y-20,44,18);
    polygon(g,0x7496b7,[[x-26,y-19],[x,y-35],[x+26,y-19]]);
    g.fillStyle(0xf5f0dc).fillRect(x-15,y-19,5,16).fillRect(x-2,y-19,5,16).fillRect(x+12,y-19,5,16);
    g.fillStyle(0x8c9eaf).fillRect(x-25,y-3,50,4);
  } else {
    storefront(g,tile,x,y,level,color);
  }
}

interface TileView {
  building: Phaser.GameObjects.Graphics;
  illustration?: Phaser.GameObjects.Image;
  status: Phaser.GameObjects.Text;
  highlight: Phaser.GameObjects.Graphics;
  signature?: string;
  level?: number;
}

interface PawnView {
  plate: Phaser.GameObjects.Container;
}

interface Travel {
  key: number;
  playerId: PawnId;
  from: number;
  steps: number;
  age: number;
  duration: number;
  arrived: boolean;
}

class CityScene extends Phaser.Scene {
  private readonly getProps: () => CityBoardProps;
  private readonly onViewChange: (view: BoardView) => void;
  private readonly tileViews: TileView[] = [];
  private readonly pawnViews = new Map<PawnId, PawnView>();
  private travel?: Travel;
  private loaded = false;
  private view: BoardView = 'full';
  private reduceMotion = false;
  private lastActive?: PawnId;
  private highlighted?: number;
  private lastTiles?: BoardTile[];
  private lastPlayers?: BoardPlayer[];
  private lastCelebration?: PawnId;
  private celebrationAge = Number.POSITIVE_INFINITY;
  private seconds = 0;
  private pointer: { id: number; x: number; y: number; scrollX: number; scrollY: number; dragged: boolean } | undefined;
  private car?: Phaser.GameObjects.Graphics;
  private pennants?: Phaser.GameObjects.Graphics;
  private accents?: Phaser.GameObjects.Graphics;

  constructor(getProps: () => CityBoardProps, onViewChange: (view: BoardView) => void) {
    super('dream-city-board');
    this.getProps = getProps;
    this.onViewChange = onViewChange;
  }

  preload() {
    const base = document.documentElement.dataset.cityAssetBase ?? './dream-city/';
    this.load.image('city-park', base + 'city-park.webp');
    this.load.spritesheet('city-characters', base + 'city-characters.webp', {frameWidth:400, frameHeight:400});
    this.load.spritesheet('city-buildings', base + 'city-buildings.webp', {frameWidth:300, frameHeight:300});
  }

  create() {
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.createCity();
    this.getProps().tiles.forEach((tile,index) => this.createTile(tile,index));
    this.pennants = this.add.graphics().setDepth(8);
    this.accents = this.add.graphics().setDepth(15);
    this.car = this.add.graphics().setDepth(2);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.loaded = true;
    this.fitBoard();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this));
    if (!this.getProps().preview) this.registerPointer();
  }

  private createCity() {
    const g = this.add.graphics();
    g.fillStyle(0x95bcaa).fillRect(0,0,WORLD_W,WORLD_H);
    g.fillStyle(0xd7e8cd).fillRoundedRect(15,15,WORLD_W-30,WORLD_H-30,35);
    g.fillStyle(0x97b59c).fillRoundedRect(PAD-10,PAD-8,COLUMNS*TILE_W+20,COLUMNS*TILE_H+28,28);
    g.fillStyle(0xe8dcbf).fillRoundedRect(PAD-10,PAD-11,COLUMNS*TILE_W+20,COLUMNS*TILE_H+22,25);
    g.lineStyle(3,0xfaf3d3).strokeRoundedRect(PAD-9,PAD-10,COLUMNS*TILE_W+18,COLUMNS*TILE_H+20,23);

    const parkX = PAD+TILE_W+3, parkY = PAD+TILE_H+3;
    const parkW = TILE_W*9-8, parkH = TILE_H*9-8;
    g.fillStyle(0x518b69).fillRect(parkX,parkY,parkW,parkH);
    if (this.textures.exists('city-park')) {
      this.add.image(parkX,parkY,'city-park').setOrigin(0).setDisplaySize(parkW,parkH).setDepth(1);
    } else {
      g.fillStyle(0xaecc8c).fillRect(parkX,parkY,parkW,parkH);
      g.fillStyle(0x87bee2).fillEllipse(parkX+parkW*.32,parkY+parkH*.63,parkW*.32,parkH*.42);
      g.fillStyle(0xe7cc91).fillRoundedRect(parkX+parkW*.43,parkY+parkH*.1,55,parkH*.8,24);
      g.fillStyle(0xb2d499).fillEllipse(parkX+parkW*.65,parkY+parkH*.6,parkW*.55,parkH*.60);
      wheel(g,parkX+parkW*.7,parkY+parkH*.33,85,0xdf8d9f);
    }
    const edge = this.add.graphics().setDepth(2);
    edge.lineStyle(6,0x345d56,.5).strokeRect(parkX,parkY,parkW,parkH);
    edge.lineStyle(3,0xffecc0,.66).strokeRect(parkX+2,parkY+2,parkW-4,parkH-4);
    for (let i=0;i<10;i++) {
      const x = PAD + 56 + i * 139;
      tree(edge,x,PAD-7,.65, i%2 ? 0x73ab69 : 0x44a279);
      tree(edge,x,WORLD_H-PAD+25,.53, i%3 ? 0x6fa87b : 0x4aab92);
    }
    for (let i=0;i<7;i++) {
      const y = PAD + 144 + i*147;
      tree(edge,PAD-24,y,.53,0x5baf83);
      tree(edge,WORLD_W-PAD+24,y,.6,0x6da779);
    }
    const title = this.add.text(parkX+parkW/2,parkY+parkH*.13,'夢 想 城 市',{
      fontFamily:FONT,fontStyle:'bold',fontSize:61,color:'#fff4ca',stroke:'#2b4a53',strokeThickness:8,align:'center',
      shadow:{offsetX:1,offsetY:5,color:'#1c383b',blur:5,fill:true},
    }).setOrigin(.5).setDepth(2);
    title.setResolution(1.5);
  }

  private createTile(tile: BoardTile,index: number) {
    const {x,y}=tileOrigin(index);
    const g = this.add.graphics().setDepth(4);
    const color = accent(tile,index);
    g.fillStyle(0x534b4a,.25).fillRoundedRect(x+5,y+10,TILE_W-8,TILE_H-4,13);
    g.fillStyle(0xbfae94).fillRoundedRect(x+3,y+8,TILE_W-8,TILE_H-3,13);
    g.fillStyle(tile.kind === 'land' ? 0xfff7e0 : 0xfff4d4).fillRoundedRect(x+3,y+3,TILE_W-8,TILE_H-6,13);
    g.lineStyle(1.4,0xae9b82,.75).strokeRoundedRect(x+3,y+3,TILE_W-8,TILE_H-6,13);
    g.fillStyle(color).fillRoundedRect(x+8,y+7,TILE_W-18,9,5);
    g.fillStyle(color,.20).fillRoundedRect(x+7,y+54,TILE_W-16,39,10);
    g.fillStyle(tile.kind === 'start' ? 0x1d6958 : 0xfffcf1).fillCircle(x+18,y+24,12);
    this.add.text(x+18,y+24,String(index+1),{
      fontFamily:FONT,fontStyle:'bold',fontSize:16,color:tile.kind === 'start' ? '#ffffff' : '#365467',
    }).setOrigin(.5).setDepth(6).setResolution(1.5);
    const building = this.add.graphics().setDepth(5);
    const illustrationIndex=BUILDING_ART.indexOf(tile.art??'');
    const illustration=illustrationIndex >= 0 && this.textures.exists('city-buildings')
      ? this.add.image(x+TILE_W/2-5,y+55,'city-buildings',illustrationIndex).setOrigin(.5,1).setDisplaySize(64,54).setDepth(5)
      : undefined;
    this.add.text(x+TILE_W/2-1,y+60,tile.kind === 'start' ? '起點 →' : tile.name,{
      fontFamily:FONT,fontStyle:'bold',fontSize:tile.kind === 'start' ? 20 : 17,color:'#263c50',align:'center',
    }).setOrigin(.5,0).setDepth(6).setResolution(1.5);
    const status = this.add.text(x+TILE_W/2-1,y+83,'',{
      fontFamily:FONT,fontStyle:'bold',fontSize:12,color:'#576855',align:'center',
    }).setOrigin(.5,0).setDepth(6).setResolution(1.5);
    const highlight = this.add.graphics().setDepth(7);
    this.tileViews[index] = {building,illustration,status,highlight};
  }

  private updateTile(tile: BoardTile,index: number,players: BoardPlayer[]) {
    const view=this.tileViews[index];
    if (!view) return;
    const owner=players.find(player=>player.id===tile.ownerId);
    const level=tile.level ?? (owner?1:0);
    const signature=[tile.name,tile.price,level,owner?.name,owner?.color].join('|');
    if (view.signature===signature) return;
    const previousLevel=view.level ?? 0;
    view.signature=signature;
    view.level=level;
    const {x,y}=tileOrigin(index);
    const g=view.building.clear();
    const showIllustration=Boolean(view.illustration && level <= 1);
    view.illustration?.setVisible(showIllustration);
    if (!showIllustration) landmark(g,tile,x+TILE_W/2-5,y+50,level,accent(tile,index));
    if (owner) {
      view.status.setText(`${owner.name.slice(0,4)}・Lv.${level}`);
      line(g,0x475d64,2,[[x+103,y+18],[x+103,y+50]]);
      polygon(g,rgb(owner.color),[[x+103,y+18],[x+115,y+20],[x+113,y+29],[x+103,y+29]]);
      line(g,0xffffff,1,[[x+104,y+19],[x+113,y+21]],.7);
    } else {
      const description=tile.kind==='land'?`${tile.price??20} 元`:
        tile.kind==='start'?'繞城獎金':tile.kind==='challenge'?'數學任務':
        tile.kind==='chance'?'翻開機會':tile.kind==='fate'?'翻開命運':
        tile.kind==='reward'?'挑戰獎勵':'城市服務';
      view.status.setText(description);
    }
    if (level > previousLevel && previousLevel && !this.reduceMotion) {
      this.tweens.killTweensOf(g);
      g.setAlpha(.45);
      this.tweens.add({targets:g,alpha:1,duration:420,ease:'Sine.easeOut'});
    }
  }

  private registerPointer() {
    this.input.on('pointerdown',(event: Phaser.Input.Pointer)=>{
      if (this.getProps().paused) return;
      const camera = this.cameras.main;
      this.pointer={id:event.id,x:event.x,y:event.y,scrollX:camera.scrollX,scrollY:camera.scrollY,dragged:false};
    });
    this.input.on('pointermove',(event: Phaser.Input.Pointer)=>{
      const start=this.pointer;
      if (!start || start.id!==event.id || !event.isDown || this.getProps().paused) return;
      const dx=event.x-start.x,dy=event.y-start.y;
      if (Math.hypot(dx,dy)>8) start.dragged=true;
      if (!start.dragged || this.view==='full') return;
      this.setView('zoom');
      const camera=this.cameras.main;
      camera.setScroll(start.scrollX-dx/camera.zoom,start.scrollY-dy/camera.zoom);
    });
    this.input.on('pointerup',(event: Phaser.Input.Pointer)=>{
      const start=this.pointer;
      if (!start || start.id!==event.id) return;
      this.pointer=undefined;
      if (start.dragged || this.getProps().paused) return;
      const point=this.cameras.main.getWorldPoint(event.x,event.y);
      const tile=this.getProps().tiles.findIndex((_,index)=>{
        const {x,y}=tileOrigin(index);
        return point.x>=x && point.x<x+TILE_W && point.y>=y && point.y<y+TILE_H;
      });
      if (tile>=0) this.getProps().onInspect?.(tile);
    });
    this.input.on('pointerupoutside',()=>{this.pointer=undefined;});
    this.input.on('wheel',(event: Phaser.Input.Pointer,_objects: unknown,_dx: number,dy: number)=>{
      if (!this.getProps().paused && this.view!=='full' && dy) this.zoomBy(dy>0 ? -1 : 1,event.x,event.y);
    });
  }

  private get fitZoom() {
    return Math.min(this.scale.width/WORLD_W,this.scale.height/WORLD_H);
  }

  private applyZoom(zoom: number) {
    const camera=this.cameras.main;
    const padX=Math.max(0,(camera.width/zoom-WORLD_W)/2)+12/zoom;
    const padY=Math.max(0,(camera.height/zoom-WORLD_H)/2)+25/zoom;
    camera.setZoom(zoom);
    camera.setBounds(-padX,-padY,WORLD_W+padX*2,WORLD_H+padY*2);
  }

  private setView(view: BoardView) {
    if (this.view===view) return;
    this.view=view;
    this.onViewChange(view);
  }

  fitBoard() {
    if (!this.loaded) return;
    this.setView('full');
    const zoom=this.fitZoom;
    this.applyZoom(zoom);
    this.cameras.main.centerOn(WORLD_W/2,WORLD_H/2);
  }

  zoomBy(direction: number,pointerX?: number,pointerY?: number) {
    if (!this.loaded) return;
    const camera=this.cameras.main;
    const zoom=Phaser.Math.Clamp(camera.zoom*(direction>0?1.24:1/1.24),this.fitZoom,1.5);
    if (zoom<=this.fitZoom) {
      this.fitBoard();
      return;
    }
    this.setView('zoom');
    if (pointerX!==undefined && pointerY!==undefined) {
      const delta=1/camera.zoom-1/zoom;
      this.applyZoom(zoom);
      camera.setScroll(camera.scrollX+(pointerX-camera.width*.5)*delta,camera.scrollY+(pointerY-camera.height*.5)*delta);
    } else this.applyZoom(zoom);
  }

  followPawn() {
    if (!this.loaded) return;
    this.setView('follow');
    this.focusActive(true);
  }

  private focusActive(changeZoom: boolean) {
    const active=this.getProps().players.find(player=>player.id===this.getProps().activePlayerId);
    if (!active) return;
    const camera=this.cameras.main;
    if (changeZoom) this.applyZoom(Math.max(this.fitZoom,this.scale.width<580?.58:.69));
    const point=tileOrigin(active.position);
    camera.centerOn(point.x+TILE_W*.5,point.y+TILE_H*.5);
  }

  private onResize() {
    if (this.view==='full') this.fitBoard();
    else {
      this.applyZoom(Math.max(this.fitZoom,this.cameras.main.zoom));
      if (this.view==='follow') this.focusActive(false);
    }
  }

  private getPawn(player: BoardPlayer, index: number) {
    const previous=this.pawnViews.get(player.id);
    if (previous) return previous;
    const color=rgb(player.color);
    const graphics=this.add.graphics();
    graphics.fillStyle(0x2f4751,.29).fillEllipse(2,1,42,13);
    graphics.fillStyle(color).fillEllipse(0,-1,39,11);
    graphics.lineStyle(1.4,0xfff1ca,.88).strokeEllipse(0,-1,39,11);
    let figure: Phaser.GameObjects.GameObject;
    if (this.textures.exists('city-characters')) {
      figure=this.add.image(0,1,'city-characters',Phaser.Math.Clamp(player.character,0,7)).setOrigin(.5,1).setDisplaySize(65,65);
    } else {
      const body=this.add.graphics();
      body.fillStyle(color).fillRoundedRect(-13,-34,26,35,8);
      body.fillStyle(0xffdfaf).fillCircle(0,-30,12);
      body.fillStyle(0x26384a).fillCircle(-4,-31,1.5).fillCircle(4,-31,1.5);
      figure=body;
    }
    const badge=this.add.text(0,-5,String(index+1),{
      fontFamily:FONT,fontStyle:'bold',fontSize:13,color:'#ffffff',stroke:'#22364a',strokeThickness:4,
    }).setOrigin(.5,0).setResolution(1.5);
    const plate=this.add.container(0,0,[graphics,figure,badge]).setDepth(10);
    const view={plate};
    this.pawnViews.set(player.id,view);
    return view;
  }

  private pawnAt(index: number,offset: number) {
    const {x,y}=tileOrigin(index);
    const dx=[-16,13,-2,23][offset%4];
    const dy=[0,-11,8,-2][offset%4];
    return {x:x+TILE_W*.57+dx,y:y+53+dy};
  }

  private syncTravel(props: CityBoardProps,delta: number) {
    const moving=props.moving;
    if (!moving) {
      this.travel=undefined;
      return;
    }
    if (this.travel?.key!==moving.key || this.travel.playerId!==moving.playerId) {
      const steps=Phaser.Math.Clamp(Math.trunc(moving.steps),-40,40);
      const duration=this.reduceMotion || props.fast || Math.abs(steps)>12 ? 63 : 165;
      this.travel={key:moving.key,playerId:moving.playerId,from:moving.from,steps,age:0,duration,arrived:false};
    }
    const travel=this.travel;
    if (!travel || travel.arrived || props.paused) return;
    travel.age=Math.min(travel.duration*Math.abs(travel.steps),travel.age+delta);
    if (travel.age>=travel.duration*Math.abs(travel.steps)) {
      travel.arrived=true;
      props.onArrive?.();
    }
  }

  private pawnCoordinates(player: BoardPlayer,index: number) {
    const travel=this.travel;
    if (travel?.playerId!==player.id) return {...this.pawnAt(player.position,index), hop:0};
    const steps=Math.abs(travel.steps);
    if (!steps) return {...this.pawnAt(travel.from,index),hop:0};
    const direction=Math.sign(travel.steps);
    if (travel.arrived) return {...this.pawnAt(travel.from+direction*steps,index),hop:0};
    const progress=travel.age/travel.duration;
    const completed=Math.floor(progress);
    const t=Phaser.Math.Easing.Sine.InOut(progress-completed);
    const from=this.pawnAt(travel.from+direction*completed,index);
    const to=this.pawnAt(travel.from+direction*(completed+1),index);
    return {x:Phaser.Math.Linear(from.x,to.x,t),y:Phaser.Math.Linear(from.y,to.y,t),hop:Math.sin(Math.PI*t)*13};
  }

  private animateDistrict() {
    const g=this.car?.clear();
    if (!g) return;
    const x=PAD+(this.seconds*55% (WORLD_W-PAD*2)),y=WORLD_H-11;
    g.fillStyle(0xd57464).fillRoundedRect(x-12,y-6,24,7,3);
    g.fillStyle(0xf1bd93).fillRoundedRect(x-7,y-10,12,5,2);
    g.fillStyle(0x47616a).fillCircle(x-7,y+2,3).fillCircle(x+7,y+2,3);
    const lane=this.pennants?.clear();
    if (!lane) return;
    for (let i=0;i<4;i++) {
      const x0=PAD+(i+1)*TILE_W*2.04, y0=PAD+TILE_H+2;
      const flutter=Math.sin(this.seconds*3+i)*2;
      polygon(lane,ICON_COLORS[i],[[x0,y0],[x0+12,y0],[x0+6,y0+16+flutter]]);
    }
  }

  update(_time: number,delta: number) {
    if (!this.loaded) return;
    const props=this.getProps();
    const elapsed=Math.min(50,Math.max(0,delta));
    if (!props.paused) this.seconds+=elapsed/1000;
    this.syncTravel(props,elapsed);
    if (props.tiles!==this.lastTiles || props.players!==this.lastPlayers) {
      props.tiles.forEach((tile,index)=>this.updateTile(tile,index,props.players));
      this.lastTiles=props.tiles;
      this.lastPlayers=props.players;
    }
    if (props.celebration!==this.lastCelebration) {
      this.lastCelebration=props.celebration;
      if (props.celebration!==undefined) this.celebrationAge=0;
    }
    if (!props.paused) this.celebrationAge+=elapsed;
    const spark=this.accents?.clear();
    const retained=new Set(props.players.map(player=>player.id));
    for (const [id,view] of this.pawnViews) {
      if (!retained.has(id)) {
        view.plate.destroy();
        this.pawnViews.delete(id);
      }
    }
    const active=props.players.find(player=>player.id===props.activePlayerId);
    const highlighted=this.travel && !this.travel.arrived
      ? Phaser.Math.Wrap(this.travel.from+Math.sign(this.travel.steps)*Math.floor(this.travel.age/this.travel.duration),0,40)
      : active?.position;
    if (this.highlighted!==highlighted || this.lastActive!==active?.id) {
      if (this.highlighted!==undefined) this.tileViews[this.highlighted]?.highlight.clear();
      if (highlighted!==undefined) {
        const {x,y}=tileOrigin(highlighted);
        this.tileViews[highlighted]?.highlight.lineStyle(4,rgb(active?.color ?? '#257c6e'),.92).strokeRoundedRect(x+4,y+4,TILE_W-10,TILE_H-8,12);
      }
      this.highlighted=highlighted;
    }
    props.players.forEach((player,index)=>{
      const pawn=this.getPawn(player,index),point=this.pawnCoordinates(player,index);
      const isActive=player.id===props.activePlayerId;
      let dy=point.hop;
      if (!this.reduceMotion) dy+=(Math.sin(this.seconds*4+index)+1)*(isActive?1.4:.7);
      const age=this.celebrationAge;
      if (isActive && age < 860 && spark) {
        if (props.mood === 'sad') {
          dy-=3*Math.sin(age/860*Math.PI);
          spark.fillStyle(0x6d9dcb,1-age/900).fillEllipse(point.x+23, point.y-44+age*.075,5,9);
        } else {
          if (!this.reduceMotion) dy+=Math.sin(age/860*Math.PI)*19;
          for(let i=0;i<7;i++){
            const theta=i*Math.PI*2/7;
            const radius=10+age*.052;
            const x=point.x+Math.cos(theta)*radius,y=point.y-37+Math.sin(theta)*radius;
            const size=3+2*Math.sin(age/860*Math.PI);
            polygon(spark,i%2?0xffc560:0xfff2a0,[[x,y-size],[x+size/2,y],[x,y+size],[x-size/2,y]],1-age/860);
          }
        }
      }
      pawn.plate.setPosition(point.x,point.y-dy).setDepth(11+index+(isActive?5:0));
      if (isActive && this.view==='follow' && !props.paused) {
        const camera=this.cameras.main;
        const viewX=camera.scrollX+camera.width*.5,viewY=camera.scrollY+camera.height*.5;
        camera.centerOn(Phaser.Math.Linear(viewX,point.x,.13),Phaser.Math.Linear(viewY,point.y,.13));
      }
    });
    this.lastActive=active?.id;
    if (!this.reduceMotion) this.animateDistrict();
  }
}

export function CityBoard(props: CityBoardProps) {
  const surface=useRef<HTMLDivElement>(null);
  const liveProps=useRef(props);
  liveProps.current=props;
  const scene=useRef<CityScene|null>(null);
  const [view,setView]=useState<BoardView>('full');

  useEffect(()=>{
    const host=surface.current;
    if (!host) return;
    const board=new CityScene(()=>liveProps.current,setView);
    scene.current=board;
    const game=new Phaser.Game({
      type:Phaser.CANVAS,
      parent:host,
      width:host.clientWidth || 620,height:host.clientHeight || 425,
      scale:{mode:Phaser.Scale.RESIZE},
      scene:board,backgroundColor:'#95bcaa',
      loader:{imageLoadType:'HTMLImageElement'},
      render:{antialias:true,roundPixels:false},
      audio:{noAudio:true},
      input:props.preview ? false : {mouse:{preventDefaultWheel:false},touch:{capture:false}},
      banner:false,
    });
    return ()=>{
      scene.current=null;
      game.destroy(true);
    };
  },[props.preview]);

  return (
    <section className="city-board-shell" aria-label={props.preview ? '夢想城市棋盤預覽' : '夢想城市棋盤'} data-view={view}>
      <div className="city-board-surface" ref={surface} aria-hidden="true" />
      {!props.preview && <div className="city-board-nav">
        <select className="city-board-locator" aria-label="查詢地點" value=""
          onChange={event=>{
            if (event.target.value!=='') props.onInspect?.(Number(event.target.value));
          }} disabled={props.paused}>
          <option value="" disabled>查詢地點</option>
          {props.tiles.map((tile,index)=><option value={index} key={index}>{index+1}．{tile.name}</option>)}
        </select>
        <div className="city-board-tools" role="group" aria-label="地圖縮放與追蹤">
          <button type="button" aria-label="縮小地圖" title="縮小地圖" onClick={()=>scene.current?.zoomBy(-1)} disabled={props.paused}>−</button>
          <button type="button" aria-label="放大地圖" title="放大地圖" onClick={()=>scene.current?.zoomBy(1)} disabled={props.paused}>＋</button>
          <button type="button" aria-pressed={view==='full'} onClick={()=>scene.current?.fitBoard()} disabled={props.paused}>全圖</button>
          <button type="button" aria-pressed={view==='follow'} onClick={()=>scene.current?.followPawn()} disabled={props.paused}>跟隨棋子</button>
        </div>
      </div>}
    </section>
  );
}
