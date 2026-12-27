interface Disposable {
  dispose(): void;
}

/**
 * Baked resources used by more than one scene. The first caller builds, later callers wait for the
 * same result. Owned by the universe: scenes never dispose what they took from here.
 */
export class SharedAssets {
  private readonly entries = new Map<string, Promise<Disposable>>();
  private readonly awaited = new Map<string, Array<(made: Promise<Disposable>) => void>>();
  private disposed = false;

  share<T extends Disposable>(key: string, build: () => Promise<T>): Promise<T> {
    const known = this.entries.get(key);
    // The key stands for one builder, so the stored type is the caller's own.
    if (known) return known as Promise<Disposable> as Promise<T>;
    const made = build();
    this.entries.set(key, made);
    this.awaited.get(key)?.forEach((deliver) => deliver(made));
    this.awaited.delete(key);
    void made.then(
      (asset) => {
        // Finished after the page had already let go of the scene.
        if (this.disposed) asset.dispose();
      },
      // A failed build reaches every caller through the promise itself.
      () => undefined,
    );
    return made;
  }

  /** For a resource only its owner can build: waits until that owner shares it. */
  need<T extends Disposable>(key: string): Promise<T> {
    const known = this.entries.get(key);
    if (known) return known as Promise<Disposable> as Promise<T>;
    return new Promise<Disposable>((resolve) => {
      this.awaited.set(key, [...(this.awaited.get(key) ?? []), resolve]);
    }) as Promise<T>;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const made of this.entries.values()) {
      void made.then(
        (asset) => asset.dispose(),
        () => undefined,
      );
    }
    this.entries.clear();
  }
}
