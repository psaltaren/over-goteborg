# Provspelning av "Sista leveransen"

Tre personer, en i taget, cirka 30 minuter var. Spelet är från 15 år: blod, vapen och avhuggna kroppsdelar.

## Före

1. Starta spelet om det inte redan är igång: `bun run dev`.
2. Ge varje person en egen siffra. Skriv aldrig namn i adressen.
   - Person 1: http://localhost:5180/?jakt&prov=1
   - Person 2: http://localhost:5180/?jakt&prov=2
   - Person 3: http://localhost:5180/?jakt&prov=3
3. Hörlurar på. Helst någon som spelar ofta, någon som sällan spelar och någon däremellan.
4. Säg att spelet loggar vad som händer i det, att loggen stannar på din dator, och att man får sluta när man vill.

Varje siffra har sin egen sparade plats och sina egna slut, så din egen omgång påverkas inte.

## Under

Säg bara: "Spela som du vill, och tänk gärna högt." Hjälp inte till förrän någon suttit fast i två minuter. Skriv i så fall upp var.

Titta efter:

- Förstår personen vad som ska göras utan att fråga?
- Lyssnar personen på Mira, eller springer därifrån?
- Används kontrollistan, eller stängs den av (H)? Vilken knapp letar man efter?
- Prövas skydd, tungt slag och telefonerna, eller bara vanliga slag?
- Vid portvalet: läses texten, och hörs det varför personen väljer som den gör?
- När skrattar, hoppar till eller suckar personen?
- Efter en död: direkt på det igen, eller en paus?

## Efter, fem frågor

1. Vad gick det ut på, med dina ord?
2. När var det som bäst?
3. När ville du sluta, om du ville det?
4. Vad var orättvist?
5. Skulle du spela igen för att få ett annat slut?

## Läs av

```
bun scripts/playtest.ts      # alla
bun scripts/playtest.ts 2    # bara person 2
```

Där står tiden per del, vad man dog av, var man stod still länge, valet, och var man slutade. Loggen ligger i `playtest/`, som aldrig hamnar i Git. Radera mappen när du är klar.

Ändra det som minst två av tre fastnar på. Det bara en säger är en smaksak tills någon till säger det.

## I mobilen

Telefonen måste nå datorn, så starta en egen server för det medan ni provar:

```
bunx vite --host --port 5181
```

Öppna adressen som står vid `Network` och lägg till `?jakt&prov=4`. Alla på samma nätverk når den så länge den är igång, så gör det hemma och stäng den efteråt med Ctrl+C.
