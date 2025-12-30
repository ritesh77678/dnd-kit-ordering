"use client"
import { DndContext, closestCenter, DragOverlay, defaultDropAnimationSideEffects } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState, useMemo } from "react";
import { data, TreeNode } from "../page";



// --- Logic to handle the tree update ---
const updateTree = (nodes: TreeNode[], activeId: string, overId: string): TreeNode[] => {
    let draggedNode: TreeNode | null = null;

    // 1. Remove the active node
    const remove = (list: TreeNode[]): TreeNode[] => {
        return list.reduce((acc: TreeNode[], node) => {
            if (node.id === activeId) {
                draggedNode = node;
                return acc;
            }
            if (node.children) {
                return [...acc, { ...node, children: remove(node.children) }];
            }
            return [...acc, node];
        }, []);
    };

    const newTree = remove(nodes);
    if (!draggedNode) return nodes;

    // 2. Insert the node relative to the 'over' node
    const insert = (list: TreeNode[]): TreeNode[] => {
        const overIndex = list.findIndex(n => n.id === overId);
        if (overIndex !== -1) {
            const result = [...list];
            // This is the "secret sauce": deciding if it goes before or after
            // For simplicity, we'll insert after the target
            result.splice(overIndex + 1, 0, draggedNode!);
            return result;
        }
        return list.map(n => n.children ? { ...n, children: insert(n.children) } : n);
    };

    return insert(newTree);
};

function SortableNode({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: node.id,
        data: { node }
    });

    const style = {
        transform: CSS.Translate.toString(transform),
        transition,
        marginLeft: `${depth * 20}px`,
        opacity: isDragging ? 0.3 : 1, // Makes the original spot look "empty"
    };

    return (
        <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
            <div className={`p-3 mb-2 rounded-xl shadow border cursor-grab bg-white ${node.type === 'chapter' ? 'font-bold' : ''}`}>
                {node.name}
            </div>
            {node.children?.map(child => (
                <SortableNode key={child.id} node={child} depth={depth + 1} />
            ))}
        </div>
    );
}

export default function NestedSortable() {
    const [items, setItems] = useState<TreeNode[]>(data);

    // Flatten IDs so dnd-kit sees them all as one list for animations
    const flattenedIds = useMemo(() => {
        const ids: string[] = [];
        const recurse = (list: TreeNode[]) => {
            list.forEach(n => {
                ids.push(n.id);
                if (n.children) recurse(n.children);
            });
        };
        recurse(items);
        return ids;
    }, [items]);

    function findParentAndIndex(
        nodes: TreeNode[],
        id: string
    ): { parent: TreeNode[]; index: number } | null {
        for (let i = 0; i < nodes.length; i++) {
            if (nodes[i].id === id) {
                return { parent: nodes, index: i };
            }

            if (nodes[i].children) {
                const res = findParentAndIndex(nodes[i].children!, id);
                if (res) return res;
            }
        }
        return null;
    }


    function findAndRemove(
        nodes: TreeNode[],
        id: string
    ): { tree: TreeNode[]; node?: TreeNode } {
        let removedNode: TreeNode | undefined;

        const newTree = nodes
            .map((node) => {
                // Case 1: this is the node to remove
                if (node.id === id) {
                    removedNode = node;
                    return null;
                }

                // Case 2: search in children
                if (node.children) {
                    const result = findAndRemove(node.children, id);

                    if (result.node) {
                        removedNode = result.node;
                        return {
                            ...node,
                            children: result.tree,
                        };
                    }
                }

                return node;
            })
            .filter(Boolean) as TreeNode[];

        return {
            tree: newTree,
            node: removedNode,
        };
    }


    return (
        <div className="p-10 max-w-lg mx-auto">
            <DndContext
                collisionDetection={closestCenter}
                // onDragEnd={({ active, over }) => {
                //   if (over && active.id !== over.id) {
                //     setItems(prev => updateTree(prev, active.id as string, over.id as string));
                //   }
                // }}
                onDragEnd={({ active, over }) => {
                    if (!over || active.id === over.id) return;

                    setItems((prev) => {
                        // 1. Remove dragged node
                        const { tree: withoutActive, node } =
                            findAndRemove(prev, active.id as string);

                        if (!node) return prev;

                        // 2. Find drop position
                        const target = findParentAndIndex(
                            withoutActive,
                            over.id as string
                        );

                        if (!target) return prev;

                        // 3. Insert at gap index
                        const { parent, index } = target;
                        parent.splice(index, 0, node);

                        return [...withoutActive];
                    });
                }}

            >
                <SortableContext items={flattenedIds} strategy={verticalListSortingStrategy}>
                    {items.map(node => (
                        <SortableNode key={node.id} node={node} />
                    ))}
                </SortableContext>
            </DndContext>
        </div>
    );
}