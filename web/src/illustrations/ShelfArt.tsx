import { Scene } from './Scene'

/** Shelves with jars and a box: the first thing at home. */
export function ShelfArt() {
  return (
    <Scene name="shelf">
      <path d="M40 78h144M40 146h144" strokeWidth="6" />
      <path d="M56 42h30v36H56zM60 34h22v8H60z" fill="var(--scene-paper)" />
      <path d="M104 78V52a14 14 0 0 1 28 0v26Z" fill="var(--scene-fill)" />
      <path d="M58 104h46v42H58zM58 118h46" fill="var(--scene-paper)" />
      <circle cx="150" cy="122" r="24" fill="var(--scene-fill)" />
      <path
        data-part="tick"
        pathLength="1"
        d="m139 122 8 8 15-16"
        strokeWidth="5"
      />
    </Scene>
  )
}
