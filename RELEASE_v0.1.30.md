# v0.1.30 — ImagePlayground

Adds the ImagePlayground v0.1.0 app tile, pinned source, version-tree entry and offline code pack. The shared profile SDK is published as PWA-GoogleDrive v0.1.31 via the existing Ciyan/launcher pin reconciliation. The separate Drive Worker must be deployed from that version for binary synchronization; local editing and PNG export do not require a cloud connection.

The release gate continues to require every registered active application to pass its build and test steps. The ImagePlayground integration test exercises the packaged codec and shared synchronization API with a simulated cloud backend.
