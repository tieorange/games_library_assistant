WEBAPP := webapp
NPM := npm
FIREBASE := firebase

.PHONY: install dev build preview clean firebase-rules firebase-indexes

install:
	$(NPM) --prefix $(WEBAPP) install

dev:
	$(NPM) --prefix $(WEBAPP) run dev

build:
	$(NPM) --prefix $(WEBAPP) run build

preview:
	$(NPM) --prefix $(WEBAPP) run preview

firebase-rules:
	$(FIREBASE) --project games-library-assistant deploy --only firestore:rules

firebase-indexes:
	$(FIREBASE) --project games-library-assistant deploy --only firestore:indexes

clean:
	rm -rf $(WEBAPP)/dist
