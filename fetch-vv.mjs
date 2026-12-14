/* eslint-disable no-console */
// todo: add proper logging methods / framework
import { add, endOfWeek, format, startOfWeek } from 'date-fns'
import fs from 'fs'
const config = JSON.parse(fs.readFileSync('./data/calendar-config.json'))
const url = 'https://www.voetbalvlaanderen.be/graphql'

const headers = new Headers()

headers.append('Content-Type', 'application/json')
headers.append('Origin', 'https://www.voetbalvlaanderen.be')

// Query texts as used by voetbalvlaanderen.be. The full query is sent with
// every request: the endpoint's persisted-query cache can't be relied upon.
const TEAM_CALENDAR_QUERY = `
query GetTeamCalendar ($teamId: ID!, $language: Language!, $sortByDate: SortDirection) {
  teamCalendar(teamId: $teamId, language: $language, sortByDate: $sortByDate) {
    id
    startTime
    homeTeam {
      id
      name
      clubId
      logo
      __typename
    }
    awayTeam {
      id
      name
      clubId
      logo
      __typename
    }
    outcome {
      status
      homeTeamGoals
      homeTeamPenaltiesScored
      awayTeamGoals
      awayTeamPenaltiesScored
      subscript
      __typename
    }
    series {
      id
      name
      __typename
    }
    officials {
      lastName
      firstName
      status
      personAssigned
      __typename
    }
    showScore
    state
    startDateTimeInThePassed
    ageGroup
    channel
    __typename
  }
}
`

const SERIES_AND_RANKINGS_QUERY = `
query getSeriesAndRankingsQuery($teamId: ID!, $language: Language!) {
  teamSeriesAndRankings(teamId: $teamId, language: $language) {
    series {
      name
      serieId
      __typename
    }
    rankings {
      id
      name
      visibility {
        showRanking
        showFairplay
        __typename
      }
      rankings {
        type
        teams {
          teamId
          name
          position
          clubId
          logo
          points
          matchesPlayed
          matchesWon
          matchesLost
          matchesDrawn
          goalsFor
          goalsAgainst
          goalDifference
          fairplayPercentage
          __typename
        }
        __typename
      }
      __typename
    }
    __typename
  }
}
`

const CLUB_MATCHES_ASSIGNATIONS_QUERY = `
query clubMatchesAssignations($clubId: ID!, $language: Language!, $startDate: String!, $endDate: String!, $hasLocation: Boolean!) {
  clubMatchesAssignations(clubId: $clubId, language: $language, startDate: $startDate, endDate: $endDate, hasLocation: $hasLocation) {
    id
    state
    title
    series {
      id
      __typename
    }
    startTime
    homeTeam {
      name
      clubId
      id
      logo
      __typename
    }
    awayTeam {
      name
      clubId
      id
      logo
      __typename
    }
    officials {
      firstName
      lastName
      status
      personAssigned
      __typename
    }
    province
    outcome {
      status
      homeTeamGoals
      homeTeamPenaltiesScored
      awayTeamGoals
      awayTeamPenaltiesScored
      subscript
      __typename
    }
    location {
      pitchCode
      synthetic
      address
      postalCode
      city
      __typename
    }
    showScore
    startDateTimeInThePassed
    ageGroup
    __typename
  }
}
`

async function queryVV(operationName, query, variables) {
  console.log('querying', operationName, variables)
  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ operationName, query, variables }),
  })
  const data = await resp.json()
  if (data.errors) {
    console.error(
      'VV Error response for',
      operationName,
      variables,
      data.errors
    )
    throw new Error('VV Error response')
  }
  return data.data
}

const vvResponse = {
  teamCalendar: {},
  teamSeriesAndRankings: {},
  clubMatchesAssignations: {},
}

const clubId = '8179'
const endDayOfWeek = format(
  endOfWeek(add(new Date(), { days: 1 }), { weekStartsOn: 2 }),
  'yyyy/MM/dd'
)
const startDayOfWeek = format(
  startOfWeek(new Date(), { weekStartsOn: 1 }),
  'yyyy/MM/dd'
)
const startDate = startDayOfWeek
const endDate = endDayOfWeek

for (const team of config) {
  console.log('team.vvId', team.vvId)

  if (!team.vvId) {
    console.error(`No vv id for`, team)
    throw new Error('No vvie')
  }

  const data = await queryVV('GetTeamCalendar', TEAM_CALENDAR_QUERY, {
    teamId: team.vvId,
    language: 'nl',
    sortByDate: 'asc',
  })
  vvResponse.teamCalendar[`${team.vvId}`] = sortById(data.teamCalendar)
}

for (const team of config) {
  console.log('team.vvId', team.vvId)

  const data = await queryVV(
    'getSeriesAndRankingsQuery',
    SERIES_AND_RANKINGS_QUERY,
    { teamId: team.vvId, language: 'nl' }
  )
  vvResponse.teamSeriesAndRankings[`${team.vvId}`] = data.teamSeriesAndRankings
}

const data = await queryVV(
  'clubMatchesAssignations',
  CLUB_MATCHES_ASSIGNATIONS_QUERY,
  { clubId, language: 'nl', startDate, endDate, hasLocation: true }
)
vvResponse.clubMatchesAssignations = sortById(data.clubMatchesAssignations)

fs.writeFileSync('./data/vv-responses.json', JSON.stringify(vvResponse))

function sortById(jsonArray) {
  // Sorting the array based on the 'id' property
  return jsonArray.sort((a, b) => {
    if (Number(a.id) < Number(b.id)) {
      return -1
    }
    if (Number(a.id) > Number(b.id)) {
      return 1
    }
    return 0 // equal ids
  })
}
