# Kritische Meldungen: Antrag bei Apple (Karte 6B3F41C9)

Lino stellt den Antrag. Ohne Genehmigung gibt es keinen TestFlight-Build mit dieser Berechtigung.

## Klickanleitung

1. Am Mac oder iPhone <https://developer.apple.com/contact/request/notifications-critical-alerts-entitlement/> öffnen.
2. Mit dem Apple-Konto des Entwicklerprogramms anmelden (Account Holder).
3. Formular ausfüllen: App-Name **Todolino**, Bundle-ID **de.linolaske.todo**, Team wie in App Store Connect. Die Frage nach der Begründung mit dem Text unten beantworten (Englisch, so hineinkopieren).
4. Absenden. Apple antwortet per Mail, das kann Tage bis Wochen dauern.
5. Nach der Zusage: <https://developer.apple.com/account/resources/identifiers/list> → `de.linolaske.todo` → unter „Additional Capabilities“ **Critical Alerts** anhaken → „Save“.
6. Dem Brain Bescheid geben. Dann wird im App-Repo `TODO_CRITICAL_ALERTS = YES` gesetzt und ein neuer Build gebaut.

Sieht das Formular anders aus als beschrieben: Screenshot an die Karte, dann wird die Anleitung angepasst.

## Antragstext

> Todolino is a self-hosted task and project management app. Its users run it on their own server together with automated agents that watch their own computers and servers.
>
> We request the Critical Alerts entitlement for one narrow case only: security alarms about the user's own systems, for example a new sign-in from an unknown key, a new program reachable from the network, or a touched decoy file that indicates an intrusion. These events need a reaction within minutes, typically to disconnect or lock a machine, and often happen at night or while the phone is muted or in a Focus.
>
> Scope and safeguards:
> - Only alerts explicitly marked as a security alarm are sent as critical. Ordinary questions, reviews, comments and reminders never are.
> - The feature is off by default. The user switches it on in the app, iOS asks for permission, and it can be switched off at any time.
> - The server sends a critical alert only for alarms raised by the recipient's own connected monitoring agent. Other users or their agents cannot trigger one.
> - Expected volume is very low: alarms are rare events, far below one per day.
