import { prisma } from "../../config/prisma.js";
import { CORE_TOPICS, type CoreTopicKey } from "./coreTopics.js";

// The five core-topic Learn folders are part of the app, not just seed data:
// this makes sure they exist, are tagged with their topic key, and have a
// description. It runs when the API starts, so a fresh database, a restored
// backup or a deleted folder all end up with the same five folders.

type ExistingFolder = { id: string; name: string; topicKey: string | null; description: string | null };

export type CoreFolderAction =
  | { type: "create"; key: CoreTopicKey; name: string; description: string }
  | { type: "tag"; folderId: string; key: CoreTopicKey; description: string | null }
  | { type: "describe"; folderId: string; description: string };

// Pure: what has to happen to the existing folders to reach the five core ones.
// An admin's own description is never overwritten, only an empty one is filled.
export function planCoreFolders(existing: ExistingFolder[]): CoreFolderAction[] {
  const actions: CoreFolderAction[] = [];

  for (const topic of CORE_TOPICS) {
    const tagged = existing.find((folder) => folder.topicKey === topic.key);
    if (tagged) {
      if (!tagged.description?.trim()) {
        actions.push({ type: "describe", folderId: tagged.id, description: topic.description });
      }
      continue;
    }

    // A folder an admin already made with the same name becomes the core folder.
    const sameName = existing.find(
      (folder) => !folder.topicKey && folder.name.trim().toLowerCase() === topic.label.toLowerCase()
    );
    if (sameName) {
      actions.push({
        type: "tag",
        folderId: sameName.id,
        key: topic.key,
        description: sameName.description?.trim() ? null : topic.description
      });
      continue;
    }

    actions.push({ type: "create", key: topic.key, name: topic.label, description: topic.description });
  }

  return actions;
}

export async function ensureCoreLearnFolders() {
  const existing = await prisma.learnFolder.findMany({
    select: { id: true, name: true, topicKey: true, description: true }
  });
  const actions = planCoreFolders(existing);

  for (const action of actions) {
    if (action.type === "create") {
      await prisma.learnFolder.create({
        data: { name: action.name, description: action.description, topicKey: action.key }
      });
    } else if (action.type === "tag") {
      await prisma.learnFolder.update({
        where: { id: action.folderId },
        data: {
          topicKey: action.key,
          ...(action.description ? { description: action.description } : {})
        }
      });
    } else {
      await prisma.learnFolder.update({
        where: { id: action.folderId },
        data: { description: action.description }
      });
    }
  }

  return actions.length;
}
