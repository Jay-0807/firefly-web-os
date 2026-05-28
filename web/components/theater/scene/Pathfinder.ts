// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - easystarjs ships untyped JS
import EasyStar from 'easystarjs';

export type PathStep = { x: number; y: number };

export type PathRequest = {
  fromTileX: number;
  fromTileY: number;
  toTileX: number;
  toTileY: number;
  callback: (path: PathStep[] | null) => void;
};

export class Pathfinder {
  private finder = new EasyStar.js();
  private gridReady = false;

  setGrid(grid: number[][], walkableTiles: number[]) {
    this.finder.setGrid(grid);
    this.finder.setAcceptableTiles(walkableTiles);
    this.finder.enableDiagonals();
    this.finder.disableCornerCutting();
    this.gridReady = true;
  }

  findPath(req: PathRequest) {
    if (!this.gridReady) {
      req.callback(null);
      return;
    }
    this.finder.findPath(req.fromTileX, req.fromTileY, req.toTileX, req.toTileY, (path: PathStep[] | null) => {
      req.callback(path);
    });
    this.finder.calculate();
  }

  tick() {
    this.finder.calculate();
  }
}
