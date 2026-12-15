# Droxt1 profile README: build the SVG art in assets/ from build.mjs.
.PHONY: help setup fonts build

help: ## list the targets
	@grep -hE '^[a-z]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-8s %s\n", $$1, $$2}'

setup: node_modules fonts ## install the outline tool and fetch the fonts

node_modules: package.json
	npm install --no-audit --no-fund
	@touch node_modules

# The fonts (all SIL Open Font License) are build inputs only: the SVGs carry
# outlines, never font files, so the fonts stay out of the repo.
GOOGLE := https://github.com/google/fonts/raw/main/ofl
NOTO := https://github.com/notofonts/notofonts.github.io/raw/main/fonts
FONTS := \
	$(GOOGLE)/shipporiminchob1/ShipporiMinchoB1-ExtraBold.ttf \
	$(GOOGLE)/zenkakugothicnew/ZenKakuGothicNew-Black.ttf \
	$(GOOGLE)/sharetechmono/ShareTechMono-Regular.ttf \
	$(NOTO)/NotoSerif/hinted/ttf/NotoSerif-ExtraCondensedBlack.ttf \
	$(NOTO)/NotoSans/hinted/ttf/NotoSans-ExtraCondensedBlack.ttf \
	$(NOTO)/NotoSans/hinted/ttf/NotoSans-ExtraCondensedBold.ttf

fonts: $(addprefix fonts/,$(notdir $(FONTS))) ## download the fonts into fonts/

fonts/%.ttf:
	@mkdir -p fonts
	curl -sSfL -o $@ $(filter %/$*.ttf,$(FONTS))

build: node_modules fonts ## write assets/*.svg, desktop and phone widths
	node build.mjs

# Local render checks (preview, frames), kept out of the repo.
-include preview/preview.mk
