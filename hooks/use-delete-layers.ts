import { useSelf, useMutation } from "@/liveblocks.config";

export const useDeleteLayers = () => {
  const selection = useSelf((me) => me.presence.selection);

  return useMutation(
    ({ storage, setMyPresence }) => {
      const liveLayers = storage.get("layers");
      const liveLayerIds = storage.get("layerIds");

      const remainingSelection: string[] = [];

      for (const id of selection) {
        const layer = liveLayers.get(id);
        if (layer?.get("locked")) {
          remainingSelection.push(id);
          continue;
        }
        liveLayers.delete(id);

        const index = liveLayerIds.indexOf(id);
        if (index !== -1) {
          liveLayerIds.delete(index);
        }
      }

      setMyPresence(
        { selection: remainingSelection },
        { addToHistory: true },
      );
    },
    [selection],
  );
};
