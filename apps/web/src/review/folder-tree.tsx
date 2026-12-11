import {ArrowDown01Icon, ArrowRight01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useEffect, useState} from "react";
import type {KeyboardEvent, ReactNode} from "react";

import type {Folder} from "@/api/client";
import {filesText} from "@/i18n/messages/files";

/** What a folder tree needs from its page: how to read a branch and what a row shows. */
export interface FolderTreeSource {
  /** Reads the folders directly under a parent (null: the top); a failed read shows no branch. */
  readonly load: (parentId: string | null) => Promise<readonly Folder[]>;
  /** The folder a row reads as current, if any. */
  readonly selected: string | null;
  readonly onSelect: (folder: Folder) => void;
  /** A folder left out at every depth, such as the one being moved. */
  readonly excludedId?: string | null | undefined;
  /** Extra marks after a folder's name, such as Archived. */
  readonly renderBadge?: ((folder: Folder) => ReactNode) | undefined;
  /** A control at the end of a folder's row, such as its menu. */
  readonly renderMenu?: ((folder: Folder) => ReactNode) | undefined;
  /** Changes when every open branch should read again. */
  readonly refresh?: number | undefined;
}

/**
 * An expandable folder tree shared by the Files column and the move dialog
 * (ARTSV-59.18). Each folder row has a twisty that shows or hides the folders
 * inside it, read only when first opened, and a button that chooses it.
 * Inside a `[data-folder-tree]` container the rows answer the arrow keys:
 * Up and Down move between visible rows, Right opens a folder or steps into
 * it, Left closes it or steps out to its parent, Home and End jump to the ends.
 */
export function FolderTree({folders, ...source}: FolderTreeSource & {readonly folders: readonly Folder[]}) {
  const shown = folders.filter(({id}) => id !== source.excludedId);
  if (shown.length === 0) return null;
  return (
    <ul className="as-folder-tree">
      {shown.map((folder) => <FolderTreeItem folder={folder} key={folder.id} source={source} />)}
    </ul>
  );
}

function FolderTreeItem({folder, source}: {readonly folder: Folder; readonly source: FolderTreeSource}) {
  const [expanded, setExpanded] = useState(false);
  const {onSelect, renderBadge, renderMenu, selected} = source;
  return (
    <li data-folder-item="">
      <div className="as-folder-tree__row">
        <button
          aria-expanded={expanded}
          aria-label={expanded ? filesText.collapse(folder.name) : filesText.expand(folder.name)}
          className="as-icon-button as-folder-tree__twisty"
          data-folder-twisty=""
          onClick={() => setExpanded((open) => !open)}
          tabIndex={-1}
          type="button"
        >
          <HugeiconsIcon icon={expanded ? ArrowDown01Icon : ArrowRight01Icon} strokeWidth={1.8} />
        </button>
        <button
          aria-current={selected === folder.id ? "location" : undefined}
          className="as-folder-tree__node"
          data-folder-node=""
          onClick={() => onSelect(folder)}
          onKeyDown={folderTreeKeys}
          type="button"
        >
          <span>{folder.name}</span>
          {renderBadge?.(folder)}
        </button>
        {renderMenu?.(folder)}
      </div>
      {expanded ? <FolderTreeBranch parentId={folder.id} source={source} /> : null}
    </li>
  );
}

/** A folder tree that reads its own top level from `load(parentId)`. */
export function LoadedFolderTree({parentId, ...source}: FolderTreeSource & {readonly parentId: string | null}) {
  return <FolderTreeBranch parentId={parentId} source={source} />;
}

function FolderTreeBranch({parentId, source}: {readonly parentId: string | null; readonly source: FolderTreeSource}) {
  const [folders, setFolders] = useState<readonly Folder[] | null>(null);
  const {load, refresh} = source;
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const loaded = await load(parentId);
        if (current) setFolders(loaded);
      } catch {
        if (current) setFolders([]);
      }
    })();
    return () => { current = false; };
  }, [load, parentId, refresh]);
  if (folders === null) return null;
  const shown = folders.filter(({id}) => id !== source.excludedId);
  if (shown.length === 0) return null;
  return (
    <ul className={parentId === null ? "as-folder-tree" : "as-folder-tree as-folder-tree__branch"}>
      {shown.map((folder) => <FolderTreeItem folder={folder} key={folder.id} source={source} />)}
    </ul>
  );
}

/**
 * Arrow-key movement for any `[data-folder-node]` button inside a
 * `[data-folder-tree]` container. Rows a closed folder hides are not in the
 * page, so the visible rows are exactly the ones the keys walk.
 */
export function folderTreeKeys(event: KeyboardEvent<HTMLElement>): void {
  const node = event.currentTarget;
  const tree = node.closest("[data-folder-tree]");
  if (tree === null) return;
  const nodes = Array.from(tree.querySelectorAll<HTMLElement>("[data-folder-node]"));
  const index = nodes.indexOf(node);
  const item = node.closest("[data-folder-item]");
  const twisty = item?.querySelector<HTMLElement>(":scope > .as-folder-tree__row > [data-folder-twisty]") ?? null;
  const expanded = twisty?.getAttribute("aria-expanded") === "true";
  let target: HTMLElement | null | undefined = null;
  switch (event.key) {
    case "ArrowDown": target = nodes[index + 1]; break;
    case "ArrowUp": target = nodes[index - 1]; break;
    case "Home": target = nodes[0]; break;
    case "End": target = nodes.at(-1); break;
    case "ArrowRight":
      if (twisty !== null && !expanded) twisty.click();
      else target = item?.querySelector<HTMLElement>(":scope > ul [data-folder-node]");
      break;
    case "ArrowLeft":
      if (twisty !== null && expanded) twisty.click();
      else target = item?.parentElement?.closest("[data-folder-item]")
        ?.querySelector<HTMLElement>(":scope > .as-folder-tree__row > [data-folder-node]");
      break;
    default: return;
  }
  event.preventDefault();
  target?.focus();
}
