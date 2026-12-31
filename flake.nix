{
  description = "Sandboxed OpenCode environment for SITE IPCC development";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs {
          inherit system;
        };

        baseTools = with pkgs; [
          bash
          git
          openssh
          cacert
          curl
          wget
          jq
          which
          ps
          ripgrep
          gnugrep
          gnused
          gawkInteractive
          findutils
          file
          gnumake
          gzip
          unzip
          gnutar
          diffutils
          wl-clipboard
        ];

        devTools = with pkgs; [
          nodejs_22 # matches the Node version used in CI
          wrangler # deploys the Worker and applies D1 migrations
          python3 # runs the global pre-push hook
        ];

      in {
        # nix develop
        devShells = {
          default = pkgs.mkShell {
            buildInputs = baseTools ++ devTools;
          };
        };
      }
    );
}
