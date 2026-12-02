"use client"

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import Link from 'next/link'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Loading } from "@/components/ui/loading"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Info } from "lucide-react"

interface Project {
  id: string;
  name: string;
  path?: string;
  conversationCount: number;
  lastModified: string;
}

export function WorkspaceList() {
  const [projects, setProjects] = useState<Project[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const response = await fetch('/api/workspaces')
        const data = await response.json()
        if (!response.ok || !Array.isArray(data)) {
          setErrorMessage(
            typeof data?.error === 'string'
              ? data.error
              : 'Failed to load workspaces. Check your workspace path configuration.'
          )
          setProjects([])
          return
        }
        setErrorMessage(null)
        setProjects(data)
      } catch (error) {
        console.error('Failed to fetch projects:', error)
        setErrorMessage('Failed to load workspaces. Check your workspace path configuration.')
        setProjects([])
      } finally {
        setIsLoading(false)
      }
    }
    fetchProjects()
  }, [])

  if (isLoading) {
    return <Loading message="Loading projects..." />
  }

  const projectsWithConversations = projects.filter(project => project.conversationCount > 0)
  const projectsWithoutConversations = projects.filter(project => project.conversationCount === 0)

  return (
    <div className="space-y-8">
      {/* Projects with conversations */}
      {projectsWithConversations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Projects with Conversations</CardTitle>
            <CardDescription>
              {projectsWithConversations.length} project{projectsWithConversations.length !== 1 ? 's' : ''} with chat history
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead>Conversations</TableHead>
                  <TableHead>Last Modified</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projectsWithConversations.map((project) => (
                  <TableRow key={project.id} className="hover:bg-accent/50">
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link
                            href={`/workspace/${project.id}`}
                            className="text-blue-600 hover:underline font-medium"
                          >
                            {project.name}
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[60vw] break-all">
                          {project.path}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <span className="text-green-600 font-medium">
                        {project.conversationCount} conversation{project.conversationCount !== 1 ? 's' : ''}
                      </span>
                    </TableCell>
                    <TableCell>
                      {format(new Date(project.lastModified), 'PPp')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Projects without conversations */}
      {projectsWithoutConversations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Projects without Conversations</CardTitle>
            <CardDescription>
              {projectsWithoutConversations.length} project{projectsWithoutConversations.length !== 1 ? 's' : ''} with no chat history found
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert className="mb-4">
              <Info className="h-4 w-4" />
              <AlertDescription>
                These projects may appear empty due to folder relocation, Cursor updates, or conversations being stored in a different location.
                You can still click on a project to check if there are any legacy conversations available.
              </AlertDescription>
            </Alert>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead>Conversations</TableHead>
                  <TableHead>Last Modified</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projectsWithoutConversations.map((project) => (
                  <TableRow key={project.id} className="hover:bg-accent/50">
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link
                            href={`/workspace/${project.id}`}
                            className="text-blue-600 hover:underline font-medium"
                          >
                            {project.name}
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[60vw] break-all">
                          {project.path}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <span className="text-gray-400">0</span>
                    </TableCell>
                    <TableCell>
                      {format(new Date(project.lastModified), 'PPp')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* No projects found */}
      {projects.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No Projects Found</CardTitle>
            <CardDescription>
              No Cursor workspace projects were found in the configured location.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert variant={errorMessage ? 'destructive' : 'default'}>
              <Info className="h-4 w-4" />
              <AlertDescription>
                {errorMessage ? (
                  <>
                    {errorMessage}{' '}
                    <Link href="/config" className="underline font-medium">
                      Open configuration
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    This could be due to an incorrect workspace path configuration or no Cursor projects being available.
                    Check the{' '}
                    <Link href="/config" className="underline font-medium">
                      configuration page
                    </Link>{' '}
                    to verify your Cursor workspace storage location.
                  </>
                )}
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      )}
    </div>
  )
}